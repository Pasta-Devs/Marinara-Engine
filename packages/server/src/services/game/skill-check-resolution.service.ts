import {
  rulesetAttackDice,
  rulesetAttackNamed,
  rulesetSheetAttacks,
  rulesetShotTags,
  type ToldFightAttacks,
  toldHitDamage,
} from "./ruleset-attack-check.service.js";
import { gameInventoryTurnStart, gamePartyRoster, rulesetAdvancementTurnStart } from "./ruleset-sheet-turn.service.js";
import { currentRoomGeneration, type RoomGenerationPolicy } from "../multiplayer/generation-policy.js";
import { marinaraCardClassicByName } from "./marinara-card-classic.service.js";
// Service: Skill Check Resolution (chat-scoped)
//
// The modifier lookup a check needs: the skill bonus from the game-state snapshot, and the
// governing attribute from either playerStats or the player's character sheet. The POST
// /game/skill-check endpoint and generation post-processing, which rolls the GM's sparse tags,
// share it.

import {
  normalizeCharacterLookupName,
  applyRulesetSheetOp,
  readRulesetLive,
  rulesetBuysNamed,
  rulesetCheckBuys,
  rulesetCheckMarks,
  rulesetDreadTaken,
  rulesetRollBoughtUp,
  recordOrEmpty,
  CHARACTER_NAME_PARTICLES,
  uniqueCharacterKeyFor,
  planRulesetUse,
  rulesetEntryNamed,
  createSkillCheckTagRegex,
  formatPoolSlotName,
  formatSkillCheckResultSummary,
  readGmTagAttributes,
  isEngineRollableSkillCheckTag,
  parseSkillCheckTagBody,
  serializeResolvedSkillCheckTag,
  serializeSparseSkillCheckTag,
  defaultRulesetSheetBuild,
  evaluateRulesetSheetLive,
  matchRulesetCheckTarget,
  parseDiceNotation,
  readRulesetWoundPenalty,
  rollAgainstCheck,
  rulesetCheckOverride,
  rulesetStateDefault,
  rulesetDefinitionForCheck,
  rollDiceHighestCheck,
  rollSymbolPoolCheck,
  rulesetSymbolPoolRatings,
  rollDicePoolCheck,
  resolveRulesetValueRef,
  RULESET_POOL_MAX_DICE,
  rulesetCheckAdjust,
  rulesetDifficultyStep,
  rulesetUntrainedRule,
  rulesetDifficultyStepDc,
  rulesetLadderTargetFor,
  rulesetPoolSize,
  rulesetPoolMaxSuccesses,
  rollDiceSumCheck,
  rulesetCheckModifier,
  readRulesetSheetEnvelope,
  type EvaluatedRulesetSheet,
  type RPGAttributes,
  type RulesetCatalogEntriesById,
  type RulesetDefinition,
  type RulesetSaveAgainst,
  type RulesetUntrained,
  type RulesetLiveState,
  type RulesetLiveStates,
  type RulesetSheetBuild,
  type RulesetValueRef,
  type SkillCheckResult,
  type SkillCheckTag,
  rulesetCardItems,
  rulesetCheckEffects,
  rulesetCheckRollMode,
  rulesetCheckSources,
  rulesetTierAddsProficiency,
  rulesetContextualCheck,
  rulesetContextualItems,
  rollRulesetCheckModifiers,
  type RulesetCheckSource,
  type RulesetContextualItem,
  type RulesetCheckEffects,
  type RulesetCheckTarget,
  type RulesetSheetItem,
  rulesetCheckStance,
  rulesetSheetDead,
  readMarinaraCardProgression,
  createMarinaraCardProgression,
  gameCardTemperament,
  partyTemperamentFallback,
  type MarinaraCardClassic,
  type MarinaraPartyTemperament,
  type MarinaraStats,
} from "@marinara-engine/shared";
import { loadGameInventoryItemBook } from "./game-inventory.service.js";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
// Type-only, deliberately: the pool service imports this module for the resolver and the
// modifier context, so a value import here would close the cycle.
import type { GameDicePoolSession } from "./dice-pool.service.js";
import { logPoolDcFit } from "./dice-pool.service.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createGameStateStorage, parseStoredRulesetLive } from "../storage/game-state.storage.js";
import { rollDieSecurely } from "./dice-rng.js";
import { loadRulesetRegistry, resolveGameRuleset } from "./ruleset-registry.service.js";
import {
  attributeModifier,
  getGoverningAttribute,
  mapSheetAttributesToRPG,
  mrpgCheckModifier,
  mrpgStatForSkill,
  readContextAttributeScore,
  resolveSkillCheck,
} from "./skill-check.service.js";
import { readPersonaFields } from "@marinara-engine/shared";
import { trimmedStringOrEmpty } from "../../utils/large-json.js";

const personaFieldsOrNull = <T extends Parameters<typeof readPersonaFields>[0]>(row: T | null) =>
  row ? readPersonaFields(row) : null;

/** A check that names its difficulty only by a ladder step no ladder here has, so there is no number
 *  to roll it against. Its own class so the endpoint can answer it as the caller's mistake. */
export class SkillCheckDifficultyError extends Error {
  constructor(skill: string) {
    super(`The check ${skill} names no difficulty this game's rules can read`);
    this.name = "SkillCheckDifficultyError";
  }
}

/** A check on a skill or save the ruleset does not let this character attempt untrained. Its own
 *  class so the endpoint can answer it as a check that is not there to roll. */
export class SkillCheckUntrainedError extends Error {
  constructor(skill: string) {
    super(`The check ${skill} cannot be attempted untrained under this game's rules`);
    this.name = "SkillCheckUntrainedError";
  }
}

/** A check whose `who=` looks like a party member but picks out no one of them, in a ruleset game. */
export class SkillCheckRollerError extends Error {
  constructor(who: string) {
    super(`"${who}" does not name one party member`);
    this.name = "SkillCheckRollerError";
  }
}

/** Longest skill name a check may name — matches the POST /game/skill-check schema. */
export const SKILL_CHECK_MAX_SKILL_LENGTH = 100;
/** DC bounds — likewise the endpoint's, so both paths refuse the same tags. */
export const SKILL_CHECK_MIN_DC = 1;
export const SKILL_CHECK_MAX_DC = 40;

/**
 * Everything a chat contributes to a check's modifiers, read once.
 *
 * Resolving N checks in one narration must not mean N snapshot reads, and the
 * checks in one turn must all see the same sheet.
 */
export interface SkillCheckModifierContext {
  /** `playerStats.skills` from the latest game-state snapshot, when it parsed. */
  skills: Record<string, unknown> | null;
  /** `playerStats.attributes` — engine shape, never seeded today but preferred when present. */
  attributes: Record<string, unknown> | null;
  /** The player card's free-form `rpgStats.attributes`, mapped to the strict shape. */
  sheetAttributes: Partial<RPGAttributes>;
  /**
   * Present only when the game pinned a ruleset the install can honour. Every check then comes from
   * the ruleset's resolution kind and the party's ruleset sheets, and nothing above is read. Absent
   * is `engine-legacy`: the Engine's own arithmetic, from the fields above.
   */
  ruleset?: SkillCheckRulesetContext;
  /**
   * In a game on MRPG classes, the character's MRPG stats (their active class's body), which a check
   * then reads instead of any Legacy attributes. Absent for a card with no MRPG
   * progression yet, which reads its sheet as before.
   */
  mrpgStats?: MarinaraStats;
  /** Shared Game legacy checks resolve the explicitly named room card, never another player. */
  roomCharacters?: Map<
    string,
    Pick<SkillCheckModifierContext, "skills" | "attributes" | "sheetAttributes" | "mrpgStats">
  >;
}

/** Works a card's sheet and wound penalty out again once a check moved something on it, for the checks after it. */
export function readSheetAgain(ruleset: SkillCheckRulesetContext, key: string): void {
  const { definition, live } = ruleset;
  const build = ruleset.builds.get(key);
  if (!build || !ruleset.sheets.has(key)) return;
  ruleset.sheets.set(key, evaluateRulesetSheetLive(definition, build, live[key], ruleset.items.get(key)));
  if (!definition.resolution.penaltyFrom) return;
  const penalty = readRulesetWoundPenalty(definition, build, live[key], definition.resolution.penaltyFrom);
  if (penalty !== 0) ruleset.penalties.set(key, penalty);
  else ruleset.penalties.delete(key);
}

export interface SkillCheckRulesetContext {
  definition: RulesetDefinition;
  /** Normalized card name of the player, whose sheet answers a check that names nobody. */
  playerKey: string | null;
  /** Evaluated sheet per normalized card name. */
  sheets: Map<string, EvaluatedRulesetSheet>;
  /** The BUILD behind each of those sheets, which `applyRulesetSheetOp` needs to pay a spend.
   *  Kept beside the evaluated sheet rather than re-read, so one turn sees one sheet throughout. */
  builds: Map<string, RulesetSheetBuild>;
  /** The live state this turn started with, keyed the same way. A spend is applied on top of it,
   *  and `spentLive` is what the caller writes back. */
  live: RulesetLiveStates;
  /** The ruleset's catalog entries, when a tag on this turn named one with `use=` and the caller
   *  could fetch them. Empty otherwise, which reads exactly as a character having no such entry:
   *  the Engine cannot know what a charm costs, and guessing would apply it for free. */
  catalogs: RulesetCatalogEntriesById;
  /** What the wound track named by `resolution.penaltyFrom` costs each card's rolls, per normalized
   *  card name. Always negative or 0, worked out once per turn like the sheets beside it. Empty for
   *  a ruleset that names no penalty track, which is every ruleset written before they existed. */
  penalties: Map<string, number>;
  /** What each card holds, keyed the same way, for what their worn and carried items do to a check. */
  items: Map<string, RulesetSheetItem[]>;
  /** The ruleset's blank default build, for a party member (or a player) who has no sheet yet.
   *  It is what setup would have copied for them. A `who=` that names NOBODY in the party does
   *  not get this: it rolls with no modifier at all, because a ruleset's defaults are not neutral
   *  in every system and the Engine knows nothing about a stranger. */
  blank: EvaluatedRulesetSheet;
  /** Each card's name as written, per normalized card name, so a roller the Engine picked itself is
   *  written into the record the way the card spells it. */
  names?: Map<string, string>;
  /** The defense of the foe a told fight is against, for an attack whose tag wrote none. */
  foeDefense?: number;
  /** The told fight this turn is in, with what its prompt said of the party's attacks. */
  toldAttacks?: ToldFightAttacks;
  /** Names two cards share, which a `who=` cannot pick between, so no shorter name reaches either. */
  ambiguous?: Set<string>;
  /** True when no card is the player's own and `playerKey` is only the first card. A check that
   *  names nobody then picks its roller from the narration instead. */
  playerByPosition?: boolean;
  /** Normalized names of the cards whose member was taken out of the party: a card stays when its
   *  member leaves. Nobody is away in a game whose party list cannot be read in full. */
  away?: Set<string>;
}

/** Keeps a character's sheet after a check changed it, with the counters that reached an end they stay at (1.880). */
export type SheetSpend = (key: string, live: RulesetLiveState, ended?: Readonly<Record<string, number>>) => void;
/** Those counters with the number each ended at, by the character's lookup name. */
export type EndedTracks = Record<string, Record<string, number>>;
export function noteEndedTracks(into: EndedTracks, key: string, tracks: Readonly<Record<string, number>> = {}): void {
  if (Object.keys(tracks).length) into[key] = { ...into[key], ...tracks };
}

export interface SkillCheckRequest {
  skill: string;
  /** The difficulty to roll against. Absent only while a `difficulty=` ask has not been read against
   *  the ruleset's ladder yet; nothing rolls a request that still has none. */
  dc?: number;
  /** `difficulty=`: a ladder step picked by name. It supplies `dc` when none was written, and on a
   *  pool its per-die target. Ruleset games only. */
  difficulty?: string;
  /** `explode=` and `double=`: the face a pool rule the ruleset lets a check move fires on. */
  explode?: number;
  double?: number;
  /** `reroll=`: one of the ruleset's standing re-throws, by its id. */
  reroll?: string;
  advantage?: boolean;
  disadvantage?: boolean;
  preRolledD20?: number;
  /** The party member to roll for, in a game with a pinned ruleset. Absent means the player. */
  who?: string;
  /** `with=`: roll the skill or save with another ability than its own. Ruleset games only. */
  withAbility?: string;
  /** `for=`: what the check is made for (1.752), "climb" or "swim", for a change narrowed to it. */
  purpose?: string;
  /** `buy=` and `stakes=` (1.880): the ruleset's buys asked for by id, and what its marks cost on this check. */
  buy?: string;
  stakes?: string;
  /** `threshold=`: the per-die target a pool check counts with, where the ruleset lets it move. */
  threshold?: number;
  /** `bonus=`: dice a pool check adds or takes, where the ruleset declares situational dice. */
  bonusDice?: number;
  /** `dark=`: dark dice a keep-the-highest check adds (1.138), where the ruleset has them. */
  darkDice?: number;
  /** Difficulty dice upgraded to challenge dice (1.141). */
  upgrades?: number;
  /** Independent setback dice and optional own-pool upgrades (1.150). */
  setback?: number;
  upgradeOwn?: number;
  /** `plot=` (1.822): throw the plot die with this check. */
  plot?: boolean;
  /** `shift=` (1.823): bands to move this check's outcome. */
  shift?: number;
  /** `hunger=` (1.824): special dice among this check's pool. */
  hunger?: number;
  /** `gear=` (1.826): gear dice added to a grouped pool. */
  gear?: number;
  /** `push="true"` (1.826), and the earlier roll it pushes once the resolver has found it. */
  push?: boolean;
  pushOf?: {
    /** Where the earlier record sits in the previous reply, so one roll is pushed once per reply. */
    at?: number;
    rolls: readonly number[];
    dc?: number;
    threshold?: number;
    groups?: readonly { label: string; dice: number }[];
    /** That roll as it stands, where it is not thrown again but paid for (1.880). */
    paid?: SkillCheckResult;
  };
  /** A roll already made whose record stands: what the ruleset's `marks` and `buys` do after it is still owed. */
  rolled?: SkillCheckResult;
  /** The number a roll against the sheet's is read against, where an earlier roll of the same check settled it. */
  target?: number;
  /** `spend=`: what the player said they were spending on this check, where the ruleset offers
   *  such a purchase. The Engine decides what it costs and what it buys. */
  spend?: { pool: string; amount: number };
  /** `use=`: a catalog entry the character has, whose `mechanics.check` changes this roll. */
  useEntry?: string;
  /** `apply=`: rows or entries the character has that the Game Master says apply to this roll
   *  (Capability API 1.156). Only those that do change it, and owning one is not enough. */
  apply?: string[];
  /** What a save is made against, where the Engine itself asks for it (1.364): a story's exposure. */
  against?: RulesetSaveAgainst;
}

function parsePlayerStats(raw: unknown, chatId: string): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw !== "string") return typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch (err) {
    // Unparseable player stats cost the check its modifiers, never the turn.
    logger.warn(err, "[game/skill-check] Unparseable playerStats for chat %s; resolving without modifiers", chatId);
    return null;
  }
}

function parseChatMetadata(raw: unknown, chatId: string): Record<string, unknown> {
  if (typeof raw !== "string") return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch (err) {
    logger.warn(err, "[game/skill-check] Unparseable chat metadata for chat %s", chatId);
    return {};
  }
}

/**
 * The player's card, found by the persona's name rather than by position.
 *
 * The setup prompt asks the model for the player's card first and the party's after it, but nothing
 * enforces that order, and a wrong card would score every check against a party member's sheet with
 * nothing in the turn saying so. The persona's name is what `characterCards` is told to use for the
 * player's entry, and the chat carries the persona id.
 *
 * The first card is the last resort for the chats that give this nothing to match on: no persona
 * set, a persona that no longer exists, or a game whose cards never included one for the player.
 */
async function findPlayerCharacterCard(
  db: DB,
  cards: Array<Record<string, unknown>>,
  chatPersonaId: unknown,
  meta: Record<string, unknown>,
  chatId: string,
): Promise<Record<string, unknown> | undefined> {
  return (await findPlayerCharacterCardMatch(db, cards, chatPersonaId, meta, chatId)).card;
}

/**
 * The player's own card as a party roster is seeded with it (`gamePartyRoster`): the player is never
 * on the party list, so this is what keeps them in it. The checks, the sheet commands and the fight
 * brief all seed it here, so they count the same members away.
 */
export async function gamePlayerCardName(
  db: DB,
  chatId: string,
  meta: Record<string, unknown>,
  chatPersonaId: unknown,
): Promise<string | null> {
  const cards = Array.isArray(meta.gameCharacterCards)
    ? (meta.gameCharacterCards as Array<Record<string, unknown>>)
    : [];
  return playerRosterCard(meta, await findPlayerCharacterCardMatch(db, cards, chatPersonaId, meta, chatId));
}

/**
 * The name `gamePlayerCardName` seeds a roster with, from the card a check finds: a persona called by
 * a shorter name than its card still names that card. Where nothing said whose card is whose, the first
 * card is the player's only where the game's setup put it first (`setupPutsPlayerCardFirst`). Otherwise
 * the first card is a companion's, and one taken out of the party must not be kept in it: null.
 */
function playerRosterCard(
  meta: Record<string, unknown>,
  { card, byPosition }: { card: Record<string, unknown> | undefined; byPosition: boolean },
): string | null {
  if (byPosition && !setupPutsPlayerCardFirst(meta)) return null;
  return trimmedStringOrEmpty(card?.name) || null;
}

/**
 * Whether the game's setup made the player's card its first, read off the setup the game keeps
 * (`gameInitialSetup`), so a companion recruited or a persona changed since never changes it. A setup
 * with a persona asks for the player's card before the party's (gm-prompts' characterCardTargets), so
 * the first card stays the player's when the persona is later renamed or deleted, or the card renamed.
 * A setup with no party makes a card for nobody but the player (character_card_scope).
 */
function setupPutsPlayerCardFirst(meta: Record<string, unknown>): boolean {
  type KeptSetup = { config?: { partyCharacterIds?: unknown; personaId?: unknown } } | null | undefined;
  const kept = (meta.gameInitialSetup as KeptSetup)?.config;
  const setupConfig = meta.gameSetupConfig as { personaId?: unknown } | null | undefined;
  if (trimmedStringOrEmpty(kept?.personaId ?? setupConfig?.personaId)) return true;
  // ponytail: no card is marked as the player's, so this reads the setup, with three known misses. Where
  // the model put a companion's card first despite the persona, and the persona no longer names a card,
  // that companion is kept in the party after leaving it. The party list stands in for the setup only
  // for metadata the setup did not write, if any (a ruleset pinned by a hand-made metadata PATCH): the
  // Engine pins a ruleset (`gameRuleset`) only at setup, in the same update that keeps the setup, and
  // setups were kept before a ruleset could be chosen at creation. There, once a
  // companion is recruited, the first card is only a stand-in again and the player is counted away. And
  // a setup that made no card leaves a later recruit first, kept in the party after leaving it. The
  // upgrade is to mark the player's own card as setup makes it, and seed the roster with that.
  const ids = Array.isArray(kept?.partyCharacterIds) ? kept.partyCharacterIds : meta.gamePartyCharacterIds;
  return Array.isArray(ids) && ids.length === 0;
}

/** The player's card, and whether it is only the first card because nothing said whose it is. */
async function findPlayerCharacterCardMatch(
  db: DB,
  cards: Array<Record<string, unknown>>,
  chatPersonaId: unknown,
  meta: Record<string, unknown>,
  chatId: string,
): Promise<{ card: Record<string, unknown> | undefined; byPosition: boolean }> {
  if (cards.length === 0) return { card: undefined, byPosition: false };
  const host = currentRoomGeneration()?.participants.find((participant) => participant.isHost);
  if (host) {
    const matches = cards.filter(
      (card) =>
        normalizeCharacterLookupName(trimmedStringOrEmpty(card.name)) ===
        normalizeCharacterLookupName(host.character ?? host.persona.name),
    );
    return { card: matches.length === 1 ? matches[0] : undefined, byPosition: false };
  }
  const first = { card: cards[0], byPosition: true };
  const setupConfig =
    meta.gameSetupConfig && typeof meta.gameSetupConfig === "object" && !Array.isArray(meta.gameSetupConfig)
      ? (meta.gameSetupConfig as Record<string, unknown>)
      : null;
  const personaId = trimmedStringOrEmpty(chatPersonaId) || trimmedStringOrEmpty(setupConfig?.personaId);
  if (!personaId) return first;

  let personaName = "";
  try {
    const persona = await createCharactersStorage(db).getPersona(personaId, chatId).then(personaFieldsOrNull);
    personaName = trimmedStringOrEmpty(persona?.name);
  } catch (err) {
    // An unreadable persona costs the check its identity lookup, never the turn.
    logger.warn(err, "[game/skill-check] Could not read the persona for chat %s; using the first card", chatId);
    return first;
  }
  if (!personaName) return first;

  const wanted = normalizeCharacterLookupName(personaName);
  const playerCard = cards.find((card) => normalizeCharacterLookupName(trimmedStringOrEmpty(card.name)) === wanted);
  if (playerCard) return { card: playerCard, byPosition: false };
  // A persona called by a shorter name than its card ("Lethariel" for "Lethariel
  // Moonwhisper") is still that card, when no other card answers to the same words.
  const keys = cards.map((card) => normalizeCharacterLookupName(trimmedStringOrEmpty(card.name)));
  const shortKey = uniqueCardKeyFor(keys, personaName);
  if (shortKey) return { card: cards[keys.indexOf(shortKey)], byPosition: false };

  logger.debug("[game/skill-check] Chat %s has no card for the player; using the first card's sheet", chatId);
  return first;
}

/** Words a name may carry that pick out nobody on their own. */
const CARD_NAME_PARTICLES = CHARACTER_NAME_PARTICLES;

/**
 * The one card key a name picks out: the card's whole name, or a name every word of which is one of
 * a single card's words ("Lethariel" for "Lethariel Moonwhisper", "Moonwhisper" too), read without a
 * nickname written inside it where that is what finds the card. Null when no card answers, when two
 * do, and for a name made only of particles like "the". Shared with the sheet commands.
 */
export function uniqueCardKeyFor(keys: Iterable<string>, name: string): string | null {
  return uniqueCharacterKeyFor(keys, name);
}

/**
 * Read the chat's modifier sources: the game-state snapshot's playerStats, and the player character
 * card's sheet attributes as the fallback (playerStats.attributes is never seeded today).
 */
export async function loadSkillCheckModifierContext(
  db: DB,
  chatId: string,
  /**
   * The live state this TURN starts from, when the caller knows it: the row the turn follows, or a
   * continuation's own row, which is what the sheet-command pass later starts from too. Left out,
   * the newest stored state stands. That is right for a caller with no turn of its own, such as the
   * `POST /game/skill-check` endpoint, but a different balance for a regenerate or a swipe.
   */
  turnStartLive?: RulesetLiveStates | null,
  regenerateMessageId?: string | null,
): Promise<SkillCheckModifierContext> {
  const stateStore = createGameStateStorage(db);
  const snapshot = await stateStore.getLatest(chatId);
  const playerStats = parsePlayerStats(snapshot?.playerStats, chatId);

  const skills =
    playerStats?.skills && typeof playerStats.skills === "object"
      ? (playerStats.skills as Record<string, unknown>)
      : null;
  const attributes =
    playerStats?.attributes && typeof playerStats.attributes === "object"
      ? (playerStats.attributes as Record<string, unknown>)
      : null;

  // The chat is read even when playerStats already carries engine-shape attributes (which are
  // never seeded today), because the chat is also where a pinned ruleset lives.
  const chats = createChatsStorage(db);
  const chat = await chats.getById(chatId);
  const meta = await rulesetAdvancementTurnStart(
    db,
    chatId,
    chat ? parseChatMetadata(chat.metadata, chatId) : {},
    regenerateMessageId,
  );
  const cards = Array.isArray(meta.gameCharacterCards)
    ? (meta.gameCharacterCards as Array<Record<string, unknown>>)
    : [];

  if (meta.gameRuleset != null) {
    const pinned = resolveGameRuleset(meta, await loadRulesetRegistry());
    if (pinned.status === "ok") {
      const { card: playerCard, byPosition } = await findPlayerCharacterCardMatch(
        db,
        cards,
        chat?.personaId,
        meta,
        chatId,
      );
      // What each card holds, when the ruleset has items at all: its sheet may read them, and what one
      // does while worn or carried changes a check. The player's card the player's bag, every other
      // card its own.
      const book = pinned.definition.items
        ? await loadGameInventoryItemBook(db, { metadata: meta, resolved: pinned }, "player")
        : undefined;
      const itemsOf = book
        ? rulesetCardItems(
            book,
            await gameInventoryTurnStart(db, meta, regenerateMessageId),
            cards.map((card) => trimmedStringOrEmpty(card.name)),
            playerCard ? trimmedStringOrEmpty(playerCard.name) : null,
          )
        : undefined;
      const ruleset = buildSkillCheckRulesetContext(
        pinned.definition,
        cards,
        playerCard,
        // The live state of this chat's sheets: it is where a wound track's marks live, and a
        // check cannot know what a wound costs without them. The turn's own starting state when
        // the caller handed one over, and otherwise the snapshot read above.
        turnStartLive === undefined ? parseStoredRulesetLive(snapshot?.rulesetLive) : turnStartLive,
        undefined,
        itemsOf,
      );
      // Who left the party, off the same roster and the same seed for the player's own card as the
      // sheet commands and the fight brief count it (`gamePlayerCardName`).
      const present = await gamePartyRoster(db, chatId, meta, playerRosterCard(meta, { card: playerCard, byPosition }));
      const away = present ? new Set([...ruleset.sheets.keys()].filter((key) => !present.has(key))) : undefined;
      return {
        skills: null,
        attributes: null,
        sheetAttributes: {},
        ruleset: {
          ...ruleset,
          ...(away?.size ? { away } : {}),
          // Nothing said which card is the player's, so the first card is only a stand-in for a check
          // that names nobody.
          // Nor in a shared room, where the chat's persona is the host's and a check that names nobody
          // may be any player's.
          ...(byPosition || currentRoomGeneration() ? { playerByPosition: true } : {}),
        },
      };
    }
    // A pin the install cannot honour must not be answered with another system's arithmetic.
    // Throwing here is what makes the tag driver save the checks sparse, still owing a roll.
    throw new Error(
      `Chat ${chatId} is pinned to ruleset ${pinned.status === "unavailable" ? (pinned.ref?.id ?? "(unreadable)") : ""}, which is not available (${pinned.status === "unavailable" ? pinned.reason : pinned.status})`,
    );
  }

  const mrpgGame =
    (meta.gameSetupConfig as { marinaraClasses?: unknown } | null | undefined)?.marinaraClasses === true &&
    meta.gameRuleset == null;
  const mrpgPreview = mrpgGame ? { gameId: chatId, classic: await marinaraCardClassicByName(db, chat) } : undefined;
  let roomCharacters: SkillCheckModifierContext["roomCharacters"];
  const room = currentRoomGeneration();
  if (room) {
    roomCharacters = new Map();
    const host = room.participants.find((participant) => participant.isHost);
    const hostName = normalizeCharacterLookupName(host?.character ?? host?.persona.name ?? "");
    const names = [
      ...room.participants.map((participant) => participant.character ?? participant.persona.name),
      ...cards.map((card) => trimmedStringOrEmpty(card.name)),
    ];
    for (const name of new Set(names)) {
      const key = normalizeCharacterLookupName(name);
      if (!key) continue;
      const matches = cards.filter((card) => normalizeCharacterLookupName(trimmedStringOrEmpty(card.name)) === key);
      if (matches.length > 1) continue;
      const stats = matches[0]?.rpgStats as { attributes?: Array<{ name: string; value: number }> } | undefined;
      const isHost = key === hostName;
      const mrpg = mrpgStatsOf(meta, matches[0], mrpgPreview);
      roomCharacters.set(key, {
        skills: isHost ? skills : null,
        attributes: isHost ? attributes : null,
        sheetAttributes: mapSheetAttributesToRPG(stats?.attributes),
        ...(mrpg ? { mrpgStats: mrpg } : {}),
      });
    }
  }
  const playerCard = await findPlayerCharacterCard(db, cards, chat?.personaId, meta, chatId);
  const playerMrpg = mrpgStatsOf(meta, playerCard, mrpgPreview);
  if (attributes && !playerMrpg)
    return { skills, attributes, sheetAttributes: {}, ...(roomCharacters ? { roomCharacters } : {}) };
  const rpgStats = playerCard?.rpgStats as { attributes?: Array<{ name: string; value: number }> } | undefined;

  return {
    skills,
    attributes: null,
    sheetAttributes: mapSheetAttributesToRPG(rpgStats?.attributes),
    ...(playerMrpg ? { mrpgStats: playerMrpg } : {}),
    ...(roomCharacters ? { roomCharacters } : {}),
  };
}

/** Evaluate every party card's ruleset sheet once, so all the checks in a turn see one sheet. */
export function buildSkillCheckRulesetContext(
  definition: RulesetDefinition,
  cards: ReadonlyArray<Record<string, unknown>>,
  playerCard: Record<string, unknown> | undefined,
  /** The game's live sheet state, keyed by normalized card name. Absent means nobody is marked,
   *  which is what a game whose ruleset has no wound track always looks like. */
  live?: RulesetLiveStates | null,
  /** The ruleset's catalog entries, for a check that names one with `use=`. */
  catalogs?: RulesetCatalogEntriesById | null,
  /** The items each card holds, by the card's name, which an `itemStat` reads. */
  itemsOf?: (cardName: string) => RulesetSheetItem[],
): SkillCheckRulesetContext {
  const blankBuild = defaultRulesetSheetBuild(definition);
  const sheets = new Map<string, EvaluatedRulesetSheet>();
  const builds = new Map<string, RulesetSheetBuild>();
  const penalties = new Map<string, number>();
  const items = new Map<string, RulesetSheetItem[]>();
  const penaltyTrack = definition.resolution.penaltyFrom;
  const playerKeyForCards = playerCard ? normalizeCharacterLookupName(trimmedStringOrEmpty(playerCard.name)) : "";
  // Two cards that normalize to one name: `who=` cannot say which, so neither sheet answers it and
  // the check rolls unmodified. The player's own card is the exception; a name they share stays theirs.
  const ambiguous = new Set<string>();
  const names = new Map<string, string>();
  for (const card of cards) {
    const key = normalizeCharacterLookupName(trimmedStringOrEmpty(card.name));
    if (!key || ambiguous.has(key)) continue;
    if (sheets.has(key)) {
      if (key === playerKeyForCards) {
        if (card !== playerCard) continue;
      } else {
        // Everything read under this name goes, not just the sheet: a build or a wound penalty
        // left behind would still be applied to a name the Engine has just decided it cannot tell
        // apart, which is the opposite of rolling it unmodified.
        sheets.delete(key);
        builds.delete(key);
        penalties.delete(key);
        items.delete(key);
        names.delete(key);
        ambiguous.add(key);
        logger.warn("[game/skill-check] Two party cards are named %s; checks for that name roll unmodified", key);
        continue;
      }
    }
    const envelope = readRulesetSheetEnvelope(definition, card.rulesetSheet);
    if (card.rulesetSheet != null && !envelope) {
      logger.warn("[game/skill-check] The ruleset sheet for %s is unreadable; rolling on a blank sheet", key);
    }
    const cardBuild = envelope ? envelope.build : blankBuild;
    // Worked out against this character's live state as it stands, so a value that reads a track
    // or a pool rolls with the snapshot the turn began from.
    const held = itemsOf?.(trimmedStringOrEmpty(card.name));
    sheets.set(key, evaluateRulesetSheetLive(definition, cardBuild, live?.[key], held));
    builds.set(key, cardBuild);
    names.set(key, trimmedStringOrEmpty(card.name));
    if (held?.length) items.set(key, held);
    if (penaltyTrack) {
      const penalty = readRulesetWoundPenalty(definition, cardBuild, live?.[key], penaltyTrack);
      if (penalty !== 0) penalties.set(key, penalty);
    }
  }
  return {
    definition,
    playerKey: playerKeyForCards || null,
    sheets,
    builds,
    live: live ?? {},
    catalogs: catalogs ?? {},
    penalties,
    items,
    blank: evaluateRulesetSheetLive(definition, blankBuild),
    names,
    ambiguous,
  };
}

// What a check may BUY
//
// Some systems let a player spend a resource to change a roll they are about to make: a point of
// will for an automatic success. It cannot be two tags in one reply, because the dice are thrown
// before the `[sheet: ...]` commands are applied and there would be nothing left to change. So the
// check tag carries what was spent and ONE resolution does both.
//
// All or nothing, exactly as `planRulesetUse` already is: a spend the pool cannot cover buys
// nothing and costs nothing. The model names what the player said they were spending; the Engine
// decides what it costs and what it does, and never takes the model's word for the dice.

export interface RulesetCheckPurchase {
  /** What really left the sheet, for the record. */
  spent?: { pool: string; amount: number };
  /** What it bought, for the roller. */
  bought: {
    dice?: number;
    successes?: number;
    threshold?: number;
    reroll?: { upTo: number; mode: "once" | "until" };
    explode?: number;
    double?: number;
  };
  /** The entry it came out of, when it came out of one, by the label the ruleset gives it. */
  used?: string;
  /** The roller's own key, and the live state with the cost taken out of it. */
  key: string;
  live: RulesetLiveState;
}

/** How many times over one check may buy an entry's effect, whatever an entry's own cost is. The
 *  same reason `perCheck` exists on a standing spend: a full pool must not buy an unlosable roll. */
const MAX_ENTRY_CHECK_STEPS = 5;

/**
 * What the catalog entry the Game Master named with `use=` does to this check, and what it costs.
 *
 * The entry is matched through `planRulesetUse` itself, so one name means the same thing here as it
 * does in a `[sheet:]` command: the name the sheet shows a row under, or the label of the entry it
 * came from, and an ambiguous one is refused. What it COSTS is the plan's own steps.
 *
 * `spend=` beside `use=` is what pays for a HIGHER use of it, exactly as a spell paid out of a
 * bigger slot: an entry that declares `perCostStep` scales with how many times over the price was
 * paid, and one that does not is bought once however much was offered.
 *
 * Null for every reason there is, and in every one of them the roll is the one it would have been
 * and nothing is deducted: the ruleset has no catalogs here, the character does not have the entry,
 * the entry says nothing about checks, its kind cannot honour what it says, or the sheet cannot pay.
 */
function planRulesetEntryCheck(
  ruleset: SkillCheckRulesetContext,
  name: string | undefined,
  asked: { pool: string; amount: number } | undefined,
  who: string | undefined,
): RulesetCheckPurchase | null {
  const wanted = name?.trim();
  if (!wanted || ruleset.definition.resolution.kind !== "dice-pool") return null;
  const key = rulesetRollerKey(ruleset, who);
  const build = key ? ruleset.builds.get(key) : undefined;
  if (!key || !build) return null;

  // The SAME matcher the payment uses, so the effect and the cost can never come from two different
  // entries: a row answers to its name on the sheet as well as to the catalog's label, and a name
  // two rows answer to is refused here exactly as it is refused there.
  const found = rulesetEntryNamed(ruleset.definition, build, ruleset.catalogs, wanted);
  if (!found.ok) return null;
  const entry = found.entry;
  // The entry has to say something about checks, or using it here would spend for nothing.
  const effect = entry.mechanics?.check;
  if (!effect) return null;

  // How many times over the price was paid. One use unless the entry scales and the Game Master
  // said more was spent, and never past the Engine's own ceiling.
  const cost = entry.mechanics?.cost ?? [];
  const price = cost.length === 1 ? cost[0]! : null;
  const offered = asked && price && price.pool.trim().toLowerCase() === asked.pool.trim().toLowerCase() ? asked : null;
  const scales = !!entry.mechanics?.perCostStep;
  const steps =
    scales && offered && price && price.amount > 0 && offered.amount % price.amount === 0
      ? Math.max(1, Math.min(MAX_ENTRY_CHECK_STEPS, offered.amount / price.amount))
      : 1;

  // Paid through the same plan a `[sheet:]` `use` goes through, so an entry's counters and its
  // pool cost come off together and a price the sheet would refuse is refused here too.
  let live: RulesetLiveState = ruleset.live[key] ?? {};
  let paidPool = "";
  let paidAmount = 0;
  for (let step = 0; step < steps; step++) {
    const plan = planRulesetUse(ruleset.definition, build, live, ruleset.catalogs, { op: "use", name: wanted });
    if (!plan.ok) return null;
    for (const planned of plan.steps) {
      const applied = applyRulesetSheetOp(ruleset.definition, build, live, planned.op);
      // All or nothing: the first refusal takes the whole purchase with it.
      if (!applied.ok) return null;
      live = applied.live;
      if ("pool" in planned.op && planned.op.op === "spend") {
        if (!paidPool) paidPool = planned.op.pool;
        if (planned.op.pool === paidPool) paidAmount += planned.op.amount;
      }
    }
  }
  return {
    ...(paidPool ? { spent: { pool: paidPool, amount: paidAmount } } : {}),
    bought: {
      ...(effect.dice ? { dice: effect.dice * steps } : {}),
      ...(effect.successes ? { successes: effect.successes * steps } : {}),
      ...(effect.threshold !== undefined ? { threshold: effect.threshold } : {}),
      ...(effect.reroll ? { reroll: effect.reroll } : {}),
      ...(effect.explode !== undefined ? { explode: effect.explode } : {}),
      ...(effect.double !== undefined ? { double: effect.double } : {}),
    },
    used: entry.label,
    key,
    live,
  };
}

/**
 * What the Game Master's `spend=` actually buys on this check, and what it costs.
 *
 * Null whenever nothing is bought, for every reason there is: the ruleset offers no such purchase,
 * the tag named another pool, the points are not a whole number of purchases, or the pool cannot
 * cover it. In all of them the roll happens exactly as it would have without the tag's `spend=`,
 * and nothing is deducted.
 *
 * The number of purchases is CLAMPED to the ruleset's own `perCheck` rather than refused, the way
 * `threshold=` and `bonus=` are clamped: a player asking for more than the rules allow still gets
 * the roll, and pays only for what they got.
 */
export function planRulesetCheckPurchase(
  ruleset: SkillCheckRulesetContext,
  asked: { pool: string; amount: number } | undefined,
  who?: string,
  /** The check's own dice, before anything was added or taken: what a `"pool"` limit reads. */
  base = 0,
): RulesetCheckPurchase | null {
  const offers = ruleset.definition.resolution.spend;
  if (!asked || !offers || offers.length === 0) return null;
  const wanted = asked.pool.trim().toLowerCase();
  const offer = offers.find((entry) => {
    if (entry.pool.toLowerCase() === wanted) return true;
    const pool = ruleset.definition.sheet.live.pools.find((candidate) => candidate.id === entry.pool);
    return pool?.label.trim().toLowerCase() === wanted;
  });
  if (!offer) return null;
  // Whole purchases only. Half a point of will buys half a success in no system.
  if (!Number.isInteger(asked.amount) || asked.amount < offer.amount || asked.amount % offer.amount !== 0) return null;

  const key = rulesetRollerKey(ruleset, who);
  const build = key ? ruleset.builds.get(key) : undefined;
  // A stranger has no sheet to spend from, so there is nothing to pay with and nothing is bought.
  if (!key || !build) return null;
  const times = Math.min(rulesetSpendCap(ruleset, offer.perCheck, key, build, base), asked.amount / offer.amount);
  // A limit the sheet sets can be nothing for this character, and then nothing is bought.
  if (times < 1) return null;
  const cost = times * offer.amount;
  const paid = applyRulesetSheetOp(ruleset.definition, build, ruleset.live[key], {
    op: "spend",
    pool: offer.pool,
    amount: cost,
  });
  // `spend` refuses rather than floors when the pool is short, which is exactly the all-or-nothing
  // this needs: the effect does not apply and nothing is deducted.
  if (!paid.ok) return null;
  return {
    spent: { pool: offer.pool, amount: cost },
    bought: {
      ...(offer.dice ? { dice: offer.dice * times } : {}),
      ...(offer.successes ? { successes: offer.successes * times } : {}),
      // Bought once however many purchases were made: a die thrown again twice is one re-throw.
      ...(offer.reroll ? { reroll: offer.reroll } : {}),
    },
    key,
    live: paid.live,
  };
}

/** How many purchases of a spend one check may make, for this character on this check: the number
 *  the ruleset wrote, the value its sheet works out, or the check's own dice. Whole, never below
 *  none, and never past the most dice one pool may hold. */
function rulesetSpendCap(
  ruleset: SkillCheckRulesetContext,
  perCheck: number | "pool" | RulesetValueRef,
  key: string,
  build: RulesetSheetBuild,
  base: number,
): number {
  if (typeof perCheck === "number") return perCheck;
  const raw =
    perCheck === "pool"
      ? base
      : resolveRulesetValueRef(
          ruleset.definition,
          build,
          perCheck,
          ruleset.sheets.get(key) ?? evaluateRulesetSheetLive(ruleset.definition, build, ruleset.live[key]),
        );
  return Math.max(0, Math.min(RULESET_POOL_MAX_DICE, Math.floor(raw)));
}

/** The request with the number its named ladder step stands for, where it wrote no `dc=` of its own
 *  and the ruleset's ladder has that step. Anything else comes back exactly as it was, so a caller
 *  can read every request through this once the ruleset is in hand. */
export function readRulesetDifficulty(request: SkillCheckRequest, definition?: RulesetDefinition): SkillCheckRequest {
  if (request.dc !== undefined || !definition) return request;
  const step = rulesetDifficultyStep(definition, request.difficulty);
  return step ? { ...request, dc: rulesetDifficultyStepDc(step) } : request;
}

/**
 * The sheet key a `who=` names. The card's whole name first, then a shorter name only one card
 * answers to: `who="Lethariel"` for the card "Lethariel Moonwhisper" rolled with
 * no modifier at all. A name two cards share stays theirs and nobody's, and a name no card answers
 * to is kept as written, which is a stranger with no sheet.
 */
export function rulesetNamedKey(ruleset: SkillCheckRulesetContext, who: string): string {
  const key = normalizeCharacterLookupName(who);
  if (!key || ruleset.sheets.has(key) || ruleset.ambiguous?.has(key)) return key;
  const keys = [...ruleset.sheets.keys(), ...(ruleset.ambiguous ?? [])];
  // The name as written, so a nickname in quotes inside it can be read past.
  const found = uniqueCardKeyFor(keys, who);
  return found && ruleset.sheets.has(found) ? found : key;
}

/** Whose sheet answers a check: the card `who=` names, or the player's when it names nobody. */
export function rulesetRollerKey(ruleset: SkillCheckRulesetContext, who?: string): string | null {
  return who ? rulesetNamedKey(ruleset, who) : ruleset.playerKey;
}

/** What the roller's wound track costs this check. Always negative or 0, and 0 for a stranger, a
 *  ruleset that names no penalty track and anybody who is not marked. */
export function rulesetCheckPenaltyFor(ruleset: SkillCheckRulesetContext, who?: string): number {
  const key = rulesetRollerKey(ruleset, who);
  return (key ? ruleset.penalties.get(key) : undefined) ?? 0;
}

/** What a check name means on the roller's own sheet: a skill, save or ability the ruleset declares, or
 *  one of the roller's list rows that is a check of its own (1.161). */
export function rulesetCheckTargetFor(
  ruleset: SkillCheckRulesetContext,
  skill: string,
  who?: string,
  withAbility?: string,
  /** What it is made for (1.752), read without case. */
  purpose?: string,
): RulesetCheckTarget | null {
  const key = rulesetRollerKey(ruleset, who);
  const target = matchRulesetCheckTarget(
    ruleset.definition,
    skill,
    withAbility,
    key ? ruleset.builds.get(key) : undefined,
  );
  const named = purpose?.trim().toLowerCase();
  const found = target ?? rulesetToolCheckTarget(ruleset, skill, key, withAbility);
  return found && named ? { ...found, purpose: named } : found;
}

/** A tool, kit or set the sheet does not name, rolled with no `with=`: the roller's best ability. The Game
 *  Master's `with=` still decides when it writes one. */
function rulesetToolCheckTarget(
  ruleset: SkillCheckRulesetContext,
  skill: string,
  key: string | null,
  withAbility?: string,
): RulesetCheckTarget | null {
  if (withAbility || !/\b(?:tools?|kit|supplies|set|utensils|instruments?)\b/i.test(skill)) return null;
  const sheet = key ? ruleset.sheets.get(key) : undefined;
  if (!sheet) return null;
  let best: { id: string; value: number } | null = null;
  for (const ability of ruleset.definition.sheet.abilities) {
    const value = rulesetCheckModifier(sheet, { type: "ability", id: ability.id, label: ability.label });
    if (!best || value > best.value) best = { id: ability.id, value };
  }
  return best ? { type: "ability", id: best.id, label: skill.trim().slice(0, 100) } : null;
}

/** The attack of `who` (or the player) a check is named after. Undefined where it names none. */
function rulesetAttackFor(ruleset: SkillCheckRulesetContext, skill: string, who?: string) {
  const key = rulesetRollerKey(ruleset, who);
  const build = key ? ruleset.builds.get(key) : undefined;
  if (!key || !build) return undefined;
  const read = rulesetSheetAttacks(
    ruleset.definition,
    {
      name: ruleset.names?.get(key) ?? key,
      build,
      items: ruleset.items.get(key),
      live: ruleset.live[key],
    },
    ruleset.toldAttacks?.catalogs,
  );
  return read ? rulesetAttackNamed(skill, read.attacks) : undefined;
}

/** What they add to hit with it. */
const rulesetAttackBonusFor = (ruleset: SkillCheckRulesetContext, skill: string, who?: string) =>
  rulesetAttackFor(ruleset, skill, who)?.toHit;

/** The tags for the ammunition the told attacks among these checks shot. */
function shotTags(
  ruleset: SkillCheckRulesetContext | null | undefined,
  results: readonly SkillCheckResult[],
  content: string,
) {
  if (!ruleset) return "";
  const shots = results.flatMap((result) => {
    const key = rulesetRollerKey(ruleset, result.who);
    const items = key ? ruleset.items.get(key) : undefined;
    const attack =
      items && result.pushed === undefined ? rulesetAttackFor(ruleset, result.skill, result.who) : undefined;
    return attack?.ammo ? [{ who: ruleset.names?.get(key!) ?? key!, attack, items: items! }] : [];
  });
  return shots.length ? rulesetShotTags(shots, content) : "";
}

/** The defense an attack is rolled against when neither its tag nor the fight says one: a foe in light armor. */
const USUAL_DEFENSE = 12;

/** The rules a tag is rolled by: an attack told in the story has the attack roll's own dice. */
const rolledBy = (ruleset: SkillCheckRulesetContext, request: SkillCheckRequest): RulesetDefinition =>
  ruleset.definition.resolution.kind === "dice-sum"
    ? rulesetStoryAttack(ruleset, request).ruleset.definition
    : ruleset.definition;

/** What the highest and lowest face of an attack's die do, in the words a check's rule has for it. */
function attackNaturals({
  naturals,
}: NonNullable<NonNullable<RulesetDefinition["combat"]>["attackRoll"]>): "both" | "max-only" | "min-only" | "none" {
  const [high, low] = [naturals.max !== "none", naturals.min !== "none"];
  return high ? (low ? "both" : "max-only") : low ? "min-only" : "none";
}

/**
 * A told fight's attack, rolled as the ruleset rolls attacks. In a ruleset whose checks are rolled against the sheet's own
 * number, an attack may still be a bonus against the target's defense: Old-School Essentials rolled "Attack" as a Strength
 * check, and an attack whose tag wrote no number lost its story.
 */
export function rulesetStoryAttack(
  ruleset: SkillCheckRulesetContext,
  request: SkillCheckRequest,
): { ruleset: SkillCheckRulesetContext; request: SkillCheckRequest; atDefense?: true } {
  const { definition } = ruleset;
  const dice = rulesetAttackDice(definition);
  if (!dice) return { ruleset, request };
  const { skill, who, withAbility } = request;
  const target = rulesetCheckTargetFor(ruleset, skill, who, withAbility);
  if ((target && target.type !== "ability") || rulesetAttackBonusFor(ruleset, skill, who) === undefined)
    return { ruleset, request };
  const defense = ruleset.foeDefense ?? USUAL_DEFENSE;
  if (definition.resolution.kind === "dice-sum") {
    // The dice, and what their highest and lowest face do, are the attack roll's own: where checks have no such rule, a
    // natural 20 of a told attack was no critical hit.
    const roll = definition.combat?.attackRoll;
    const own = definition.resolution;
    return {
      ruleset: !roll
        ? ruleset
        : {
            ...ruleset,
            definition: {
              ...definition,
              resolution: {
                ...own,
                dice: roll.dice ?? own.dice,
                advantage: roll.advantage ?? own.advantage,
                naturals: { ...own.naturals, check: attackNaturals(roll) },
              } as RulesetDefinition["resolution"],
            },
          },
      request: request.dc === undefined ? { ...request, dc: defense } : request,
      atDefense: true,
    };
  }
  const roll = definition.combat!.attackRoll!;
  return {
    atDefense: true,
    ruleset: {
      ...ruleset,
      definition: {
        ...definition,
        resolution: {
          ...definition.resolution,
          kind: "dice-sum",
          dice: roll.dice,
          advantage: roll.advantage,
          naturals: { check: attackNaturals(roll), save: "none" },
          difficultyLadder: [{ label: "Defense", dc: defense }],
        } as RulesetDefinition["resolution"],
      },
    },
    // (a number below any armor is the check's own kind, a move of the sheet's number)
    request: {
      ...request,
      withAbility: undefined,
      dc: request.dc === undefined || request.dc < 5 ? defense : request.dc,
    },
  };
}

/** A check whose tag wrote no number, given the ruleset's own: an attack goes against the foe's defense, any other check
 *  gets the usual difficulty. Refused, it took both halves of its story with it: seven attacks of one fight. A push takes its number from the roll it pushes. */
export function fillRulesetDifficulty(
  ruleset: SkillCheckRulesetContext | null | undefined,
  request: SkillCheckRequest,
): SkillCheckRequest {
  if (!ruleset || request.dc !== undefined || request.difficulty || request.push) return request;
  const attack = rulesetStoryAttack(ruleset, request).request;
  if (attack.dc !== undefined) return { ...request, dc: attack.dc };
  const { resolution } = ruleset.definition;
  if (resolution.kind === "roll-against") return { ...request, dc: 0 };
  // (a pool or symbol game names its difficulty by the ladder's own words)
  const ladder = resolution.difficultyLadder;
  const middle = ladder[Math.floor((ladder.length - 1) / 2)];
  return middle ? readRulesetDifficulty({ ...request, difficulty: middle.label }, ruleset.definition) : request;
}

/** The sheet modifier a ruleset game applies for `who` (or the player) on the named check. Under
 *  `dice-pool` this is not a modifier but the size of the pool; the caller's kind decides. */
export function rulesetCheckModifierFor(
  ruleset: SkillCheckRulesetContext,
  skill: string,
  who?: string,
  withAbility?: string,
): number {
  const target = rulesetCheckTargetFor(ruleset, skill, who, withAbility);
  // Named after a weapon (with an ability beside it or not), it is an attack: what they add to hit with it.
  const attack = !target || target.type === "ability" ? rulesetAttackBonusFor(ruleset, skill, who) : undefined;
  if (attack !== undefined) return attack;
  if (who) {
    // A name that matches nobody (or two cards at once) is a stranger: no modifier at all.
    const named = ruleset.sheets.get(rulesetNamedKey(ruleset, who));
    return named ? rulesetCheckModifier(named, target) : 0;
  }
  const player = ruleset.playerKey ? ruleset.sheets.get(ruleset.playerKey) : undefined;
  return rulesetCheckModifier(player ?? ruleset.blank, target);
}

/** What the sheet's own `resolution.adjust` adds to or takes off `who`'s check (or the player's), on
 *  the same terms as the modifier beside it: a stranger has no sheet, so nothing. */
export function rulesetCheckAdjustFor(
  ruleset: SkillCheckRulesetContext,
  skill: string,
  who?: string,
  withAbility?: string,
): number {
  const { definition } = ruleset;
  if (!definition.resolution.adjust?.length) return 0;
  const target = rulesetCheckTargetFor(ruleset, skill, who, withAbility);
  if (who) {
    const key = rulesetNamedKey(ruleset, who);
    const evaluated = ruleset.sheets.get(key);
    const build = ruleset.builds.get(key);
    return evaluated && build ? rulesetCheckAdjust(definition, build, evaluated, target) : 0;
  }
  const key = ruleset.playerKey;
  const evaluated = (key ? ruleset.sheets.get(key) : undefined) ?? ruleset.blank;
  const build = (key ? ruleset.builds.get(key) : undefined) ?? defaultRulesetSheetBuild(definition);
  return rulesetCheckAdjust(definition, build, evaluated, target);
}

/** A value off `who`'s sheet (or the player's), worked out the way every other value on it is. A
 *  stranger has no sheet, so undefined. */
export function rulesetCheckValueFor(
  ruleset: SkillCheckRulesetContext,
  ref: RulesetValueRef,
  who?: string,
): number | undefined {
  const { definition } = ruleset;
  const key = rulesetRollerKey(ruleset, who);
  const evaluated = (key ? ruleset.sheets.get(key) : undefined) ?? (who ? undefined : ruleset.blank);
  if (!evaluated) return undefined;
  const build = (key ? ruleset.builds.get(key) : undefined) ?? defaultRulesetSheetBuild(definition);
  return resolveRulesetValueRef(definition, build, ref, evaluated);
}

/** What `who`'s (or the player's) active conditions, reached levels and worn or carried items do to
 *  this check. A stranger has no sheet and a player with no card no conditions or bag, so neither has
 *  anything. */
export function rulesetCheckEffectsFor(
  ruleset: SkillCheckRulesetContext,
  target: RulesetCheckTarget | null,
  who?: string,
  applied: readonly RulesetCheckSource[] = [],
  against?: RulesetSaveAgainst,
  attack?: "weapon" | "spell",
): RulesetCheckEffects {
  const key = rulesetRollerKey(ruleset, who);
  const build = key ? ruleset.builds.get(key) : undefined;
  if (!key || !build) return { modifiers: [], advantage: [], disadvantage: [], fails: [] };
  const sources = rulesetCheckSources(ruleset.definition, build, ruleset.live[key], ruleset.items.get(key));
  // Whether they add their whole proficiency to its skill (1.429), for a change narrowed to that.
  const tier = target?.type === "skill" ? ruleset.sheets.get(key)?.skillTiers[target.id] : undefined;
  return rulesetCheckEffects(
    [...sources, ...applied],
    target,
    rulesetTierAddsProficiency(ruleset.definition, tier),
    against,
    attack,
  );
}

/** The attack a check is, or undefined where it is another kind of check. */
function rulesetAttackChecked(ruleset: SkillCheckRulesetContext, request: SkillCheckRequest) {
  const target = rulesetCheckTargetFor(ruleset, request.skill, request.who, request.withAbility, request.purpose);
  return !target || target.type === "ability" ? rulesetAttackFor(ruleset, request.skill, request.who) : undefined;
}

/** The kind of told attack a check is, named after something its roller attacks with: Bless and poison count for it as
 *  they do in a played fight. Undefined for any other check. */
function namesAttack(
  ruleset: SkillCheckRulesetContext,
  target: RulesetCheckTarget | null,
  asked: Pick<SkillCheckRequest, "skill" | "who">,
): "weapon" | "spell" | undefined {
  const attack = !target || target.type === "ability" ? rulesetAttackFor(ruleset, asked.skill, asked.who) : undefined;
  return attack && (attack.spell ? "spell" : "weapon");
}

/** What the Game Master's `apply=` names mean for this roller and this check (1.156). */
export function rulesetContextualFor(
  ruleset: SkillCheckRulesetContext,
  target: RulesetCheckTarget | null,
  request: Pick<SkillCheckRequest, "apply" | "who">,
): RulesetContextualItem[] {
  if (!request.apply?.length) return [];
  const key = rulesetRollerKey(ruleset, request.who);
  const build = key ? ruleset.builds.get(key) : undefined;
  if (!key || !build) return [];
  return rulesetContextualItems(ruleset.definition, build, ruleset.catalogs, request.apply, target);
}

/** Whether a check is thrown twice once what changes it is counted: the Game Master's `mode=` and the
 *  character's own conditions and items, cancelling out. Only where the ruleset rolls twice at all. */
export function rulesetCheckThrowsTwice(ruleset: SkillCheckRulesetContext, request: SkillCheckRequest): boolean {
  const resolution = ruleset.definition.resolution;
  if (resolution.kind !== "dice-sum" || !resolution.advantage) return false;
  const target = rulesetCheckTargetFor(ruleset, request.skill, request.who, request.withAbility, request.purpose);
  const applied = rulesetContextualFor(ruleset, target, request).map((item) => item.source);
  return (
    rulesetCheckRollMode(
      request,
      rulesetCheckEffectsFor(
        ruleset,
        target,
        request.who,
        applied,
        request.against,
        namesAttack(ruleset, target, request),
      ),
    ) !== "normal"
  );
}

/** The untrained rule a check falls under: null for an ability check, for a trained skill or save,
 *  and for a stranger, who has no sheet to say what they were trained in. */
export function rulesetUntrainedFor(
  ruleset: SkillCheckRulesetContext,
  request: SkillCheckRequest,
): RulesetUntrained | null {
  const { definition } = ruleset;
  const target = rulesetCheckTargetFor(ruleset, request.skill, request.who, request.withAbility);
  if (!target || target.type === "ability" || target.row) return null;
  const sheet = request.who
    ? ruleset.sheets.get(rulesetNamedKey(ruleset, request.who))
    : ((ruleset.playerKey ? ruleset.sheets.get(ruleset.playerKey) : undefined) ?? ruleset.blank);
  if (!sheet) return null;
  const tier = (target.type === "skill" ? sheet.skillTiers : sheet.saveTiers)[target.id];
  if (tier !== undefined && tier !== definition.resolution.proficiencyTiers[0]!.id) return null;
  const entry = (target.type === "skill" ? definition.sheet.skills : definition.sheet.saves).find(
    (candidate) => candidate.id === target.id,
  );
  return entry ? rulesetUntrainedRule(definition, entry) : null;
}

/** The floors under this check (1.418), read off the roller's sheet: the highest face any of them
 *  lifts a die to, and the highest total. A `proficient` one counts only on a skill the roller adds
 *  their whole proficiency to. */
export function rulesetCheckFloorsFor(
  ruleset: SkillCheckRulesetContext,
  request: SkillCheckRequest,
  target: RulesetCheckTarget | null,
  effects: RulesetCheckEffects,
): { faceFloor?: number; totalFloor?: number; from: string[] } {
  const out: { faceFloor?: number; totalFloor?: number; from: string[] } = { from: [] };
  if (!effects.floors?.length) return out;
  const { definition } = ruleset;
  const sheet = request.who
    ? ruleset.sheets.get(rulesetNamedKey(ruleset, request.who))
    : ((ruleset.playerKey ? ruleset.sheets.get(ruleset.playerKey) : undefined) ?? ruleset.blank);
  const tier = target?.type === "skill" ? sheet?.skillTiers[target.id] : undefined;
  const trained = rulesetTierAddsProficiency(definition, tier);
  for (const { from, floor } of effects.floors) {
    if (floor.proficient && !trained) continue;
    const total = floor.total ? rulesetCheckValueFor(ruleset, floor.total, request.who) : undefined;
    if (floor.face === undefined && total === undefined) continue;
    if (floor.face !== undefined) out.faceFloor = Math.max(out.faceFloor ?? floor.face, floor.face);
    if (total !== undefined) out.totalFloor = Math.max(out.totalFloor ?? total, total);
    out.from.push(from);
  }
  return out;
}

/** Whether this check is one the character may not attempt at all, untrained. */
export function rulesetRefusesUntrained(ruleset: SkillCheckRulesetContext, request: SkillCheckRequest): boolean {
  return rulesetUntrainedFor(ruleset, request) === "refuse";
}

/** A record with no dice in it: a save something made fail without a roll, or a check with no dice
 *  (1.825). Only the Engine says either, so one a model wrote is decided again from the sheet. */
function claimsNoDice(tag: SkillCheckTag): boolean {
  const result = tag.resolvedResult;
  return !!result && (!!result.automatic || (result.resolution === "sum" && result.rolls.length === 0));
}

/** The dice asks a tag carried beyond its numbers (1.822), under the same names on a request and on a
 *  sparse ask's extras, so every path that copies a tag's freedoms copies these in one place. */
export function diceAsk(tag: SkillCheckTag | SkillCheckRequest) {
  return {
    ...(tag.plot ? { plot: true } : {}),
    ...(tag.shift != null ? { shift: tag.shift } : {}),
    ...(tag.hunger != null ? { hunger: tag.hunger } : {}),
    ...(tag.gear != null ? { gear: tag.gear } : {}),
    ...(tag.push ? { push: true } : {}),
  };
}

/** The card a `who=` names in this game, the player's own where it names nobody (1.826's push). */
export function rulesetRollerOf(ruleset: SkillCheckRulesetContext): (who: string | undefined) => string {
  return (who) => (who?.trim() ? rulesetNamedKey(ruleset, who) : (ruleset.playerKey ?? ""));
}

/** Whether a ruleset lets any of its checks be pushed (1.826): its own pool, or a check's override. */
export function rulesetDeclaresPush(definition: RulesetDefinition | undefined): boolean {
  const resolution = definition?.resolution;
  if (!resolution || resolution.kind !== "dice-pool") return false;
  return !!resolution.push || !!resolution.overrides?.some((override) => !!override.set?.push);
}

/** Whether a check with `push="true"` is a push of this ruleset, or pays for a roll that has already failed: the same
 *  words with a `buy=` that adds a bonus or a new roll. */
export function rulesetTakesPush(
  definition: RulesetDefinition | undefined,
  tag: Pick<SkillCheckTag, "push" | "buy">,
): boolean {
  return !!tag.push && (rulesetPaysLate(definition, tag.buy) || rulesetDeclaresPush(definition));
}

function rulesetPaysLate(definition: RulesetDefinition | undefined, buy: string | undefined): boolean {
  return !!definition && !!buy && rulesetBuysNamed(definition, buy).some((one) => one.dice === undefined);
}

/** The earlier roll a `push="true"` check throws again (1.826): the last record of the same check by
 *  the same character in the Game Master's previous reply, unless that one was already pushed. The
 *  dice and the per-die target are read from the saved record, never from the tag that asks for the
 *  push. The roller must match exactly: a record that names nobody is the player's. */
export function rulesetPushableRoll(
  definition: RulesetDefinition,
  tag: Pick<SkillCheckTag, "skill" | "who" | "push" | "buy">,
  lastReply: string | undefined,
  /** Which card a `who=` names, absent naming the player's own; without it names are compared as written. */
  rollerOf?: (who: string | undefined) => string,
  /** Records (by `at`) this reply has already pushed: a roll is pushed once, however often it is asked. */
  used?: ReadonlySet<number>,
): SkillCheckRequest["pushOf"] {
  const resolution = definition.resolution;
  if (!rulesetTakesPush(definition, tag) || !lastReply) return undefined;
  const late = rulesetPaysLate(definition, tag.buy);
  if (!late && resolution.kind !== "dice-pool") return undefined;
  const same = (one?: string, other?: string) =>
    (one ?? "").trim().toLowerCase() === (other ?? "").trim().toLowerCase();
  let found: SkillCheckRequest["pushOf"];
  for (const match of lastReply.matchAll(createSkillCheckTagRegex())) {
    const earlier = parseSkillCheckTagBody(match[1] ?? "");
    const rolled = earlier?.resolvedResult;
    if (!earlier || !rolled || rolled.rolls.length === 0) continue;
    // Only a pool is pushed; any failed roll may be paid for.
    if (!late && rolled.resolution !== "successes") continue;
    const sameRoller = rollerOf ? rollerOf(earlier.who) === rollerOf(tag.who) : same(earlier.who, tag.who);
    if (!same(earlier.skill, tag.skill) || !sameRoller) continue;
    found =
      rolled.pushed !== undefined || (late && (rolled.success || rolled.bought))
        ? undefined
        : {
            at: match.index,
            rolls: rolled.rolls,
            dc: rolled.dc,
            ...(earlier.threshold !== undefined ? { threshold: earlier.threshold } : {}),
            ...(rolled.groups ? { groups: rolled.groups.map(({ label, dice }) => ({ label, dice })) } : {}),
            ...(late ? { paid: rolled } : {}),
          };
  }
  return found?.at !== undefined && used?.has(found.at) ? undefined : found;
}

/** One of the ruleset's standing re-throws, by the id the Game Master named with `reroll=`, matched
 *  without case. Null for a name nothing answers to, and on a summed ruleset, which has none. */
export function rulesetStandingReroll(
  definition: RulesetDefinition,
  name: string | undefined,
): { id: string; upTo: number; mode: "once" | "until" } | null {
  const wanted = name?.trim().toLowerCase();
  if (!wanted || definition.resolution.kind !== "dice-pool") return null;
  return definition.resolution.reroll?.find((entry) => entry.id.toLowerCase() === wanted) ?? null;
}

/** One re-throw per roll: of two that would apply, the one that reaches more faces, and `until`
 *  over `once` where they reach the same. Two re-throws of the same dice are not a rule anywhere. */
function widerReroll<T extends { upTo: number; mode: "once" | "until" }>(first?: T | null, second?: T | null) {
  if (!first) return second ?? undefined;
  if (!second) return first;
  if (first.upTo !== second.upTo) return first.upTo > second.upTo ? first : second;
  return second.mode === "until" && first.mode !== "until" ? second : first;
}

interface IssuedCheckDice {
  issuedD20s: number[] | null;
  roomD20s?: ReadonlyMap<string, number[]>;
}

// Charge a submitted die only when the check has passed the refusal gates and actually uses a d20.
function submittedCheckFace(request: SkillCheckRequest, dice?: IssuedCheckDice) {
  const face = request.preRolledD20;
  if (face === undefined || !dice?.issuedD20s) return face;
  return takeIssuedD20s(dice.issuedD20s, [face], dice.roomD20s, request.who) ? face : undefined;
}

function resolveRulesetSkillCheck(
  ruleset: SkillCheckRulesetContext,
  request: SkillCheckRequest,
  rollD20?: () => number,
  /** Called with the live state a purchase paid out of, so the caller can write it back. Absent on
   *  every path that does not persist, which then rolls exactly as it would have with no spend. */
  onSpend?: SheetSpend,
  issued?: IssuedCheckDice,
  /** Pays for the dice of the ruleset's `buys` (1.880) and says how many; asked only once a roll is sure to be made.
   *  `size` is how many dice are thrown with that many bought. */
  buyDice: (size: (bought: number) => number) => number = () => 0,
): SkillCheckResult {
  const target = rulesetCheckTargetFor(ruleset, request.skill, request.who, request.withAbility, request.purpose);
  // A check the ruleset rolls its own way (1.140): its dice and rules come from the override, its
  // sheet math from the ruleset, and `when` reads the roller's own sheet.
  const override = rulesetCheckOverride(
    ruleset.definition,
    target,
    (ref) => (rulesetCheckValueFor(ruleset, ref, request.who) ?? 0) !== 0,
  );
  const definition = rulesetDefinitionForCheck(ruleset.definition, override);
  const resolution = definition.resolution;
  // An ability nobody on this sheet answers to is ignored rather than refused, so the check still
  // happens with the skill's own ability. Said once, here, where the ruleset is actually in hand.
  // On an ability check it is also ignored wherever the ruleset does not add two abilities together.
  if (request.withAbility && target && !target.withAbility) {
    logger.debug(
      "[game/skill-check] %s does nothing on %s in ruleset %s; rolling it as named",
      request.withAbility,
      request.skill,
      definition.id,
    );
  }
  // The ladder step a name picks, when the Game Master named one. `dc=` still wins where both were
  // written; the step's own target applies either way. A name no step answers to is ignored, the way
  // an unknown `with=` is.
  const step = rulesetDifficultyStep(definition, request.difficulty);
  if (request.difficulty && !step) {
    logger.debug(
      "[game/skill-check] No difficulty named %s in ruleset %s; ignoring it",
      request.difficulty,
      definition.id,
    );
  }
  const askedDc = request.dc ?? (step ? rulesetDifficultyStepDc(step) : undefined);
  // What having no training does to this check, when it does anything: nothing to roll at all, or
  // a pool's per-die target one step higher. A number the ruleset adds is already in the sheet's.
  const untrained = rulesetUntrainedFor(ruleset, request);
  if (untrained === "refuse") throw new SkillCheckUntrainedError(request.skill);
  // Every caller reads the ask against the ladder before it gets here, so this is a check nobody
  // could have rolled: thrown, so the turn saves it as the ask it still is.
  if (askedDc === undefined) throw new SkillCheckDifficultyError(request.skill);
  let modifier = rulesetCheckModifierFor(ruleset, request.skill, request.who, request.withAbility);
  const rollerKey = rulesetRollerKey(ruleset, request.who);
  // A stranger rolls with no modifier, which is right for the guard and wrong for a party member the
  // Game Master misnamed, so it is said rather than done silently.
  if (request.who && rollerKey && !ruleset.sheets.has(rollerKey)) {
    logger.warn(
      '[game/skill-check] who="%s" names no party card%s; rolling %s with no sheet modifier',
      request.who,
      ruleset.ambiguous?.has(rollerKey) ? " (two cards share it)" : "",
      request.skill,
    );
  }
  const rollerSheet =
    (rollerKey ? ruleset.sheets.get(rollerKey) : undefined) ?? (request.who ? undefined : ruleset.blank);
  const symbolRatings =
    resolution.kind === "symbol-pool" && rollerSheet
      ? rulesetSymbolPoolRatings(definition, rollerSheet, target)
      : { ability: 0, rank: 0, bonusDice: 0 };
  const purchaseBase =
    resolution.kind === "symbol-pool"
      ? Math.min(
          resolution.pool.max,
          resolution.pool.build === "sum"
            ? Math.max(0, symbolRatings.ability) + Math.max(0, symbolRatings.rank)
            : Math.max(0, symbolRatings.ability, symbolRatings.rank),
        )
      : modifier;
  // What the roller's wounds cost this check. It is applied the way the kind understands a number:
  // `dice-sum` adds it to the roll, `dice-pool` takes that many dice off the pool and the roller's
  // own clamp holds it at `pool.min`. Both go through the same `modifier` input, so there is one
  // place a wound can be forgotten rather than two.
  const penalty = rulesetCheckPenaltyFor(ruleset, request.who);
  // And what the sheet itself adds or takes on this check, applied in the same place for the same
  // reason, and said beside the wound penalty on the record.
  const adjust = rulesetCheckAdjustFor(ruleset, request.skill, request.who, request.withAbility);
  // And what the character's conditions and worn or carried items do to it (#6832): a number, a lean
  // one way or the other, or a save failed without a roll.
  const contextualAsked = rulesetContextualFor(ruleset, target, request);
  const isAttack = namesAttack(ruleset, target, request);
  let effects = rulesetCheckEffectsFor(
    ruleset,
    target,
    request.who,
    contextualAsked.map((item) => item.source),
    request.against,
    isAttack,
  );
  const isSave = target?.type === "save";
  const who = request.who ? { who: request.who } : {};
  if (isSave && effects.fails.length > 0) {
    // Nothing is thrown and nothing is bought: a spend would pay for a roll that never happens. The
    // record has no dice, as a fight's automatic failure has none.
    const pool = resolution.kind === "dice-pool";
    return {
      skill: request.skill,
      dc: pool ? Math.min(rulesetPoolMaxSuccesses(resolution), Math.max(1, Math.round(askedDc))) : askedDc,
      rolls: [],
      usedRoll: 0,
      modifier: 0,
      total: 0,
      success: false,
      criticalSuccess: false,
      criticalFailure: false,
      rollMode: "normal",
      resolution: pool ? "successes" : "sum",
      dice:
        resolution.kind === "dice-sum" || resolution.kind === "roll-against"
          ? `0d${resolution.dice.sides}`
          : resolution.kind === "symbol-pool"
            ? `0d${Math.max(...resolution.dice.map((die) => die.faces.length))}`
            : `0d${resolution.die.sides}`,
      ...(resolution.kind === "symbol-pool" ? { symbols: {}, thrown: [], symbolFaces: [], symbolLabels: {} } : {}),
      ...(resolution.kind === "roll-against" ? { against: resolution.against } : {}),
      ...(resolution.kind === "dice-highest" ? { highest: resolution.keep } : {}),
      automatic: true,
      from: effects.fails,
      // The worst band, where the ruleset has bands: a save failed without a roll failed outright.
      ...(resolution.outcomes
        ? { outcome: resolution.outcomes.tiers[resolution.outcomes.tiers.length - 1]!.label }
        : {}),
      ...who,
    };
  }
  // What the check buys, worked out and PAID before the dice are thrown, so a roll can never be
  // changed by something that turned out to be unaffordable. A caller that cannot persist the cost
  // buys nothing: the roll is then the one it would have been without the tag's `spend=`.
  // An entry the player used outranks the ruleset's own standing spend, because it is the more
  // specific thing the Game Master named. Only ONE of the two is ever bought on one check: two
  // purchases out of one `spend=` would pay for it twice.
  // And when a name WAS given, it is the only thing that can be bought. Beside a `use=`, the
  // `spend=` is that entry's own price, which is what pays for a higher use of it; buying the
  // ruleset's standing spend with it instead would take the points for an effect nobody asked for,
  // on a check where the named charm did nothing.
  const purchase = !onSpend
    ? null
    : request.useEntry?.trim()
      ? planRulesetEntryCheck(ruleset, request.useEntry, request.spend, request.who)
      : planRulesetCheckPurchase(ruleset, request.spend, request.who, purchaseBase);
  // What is still read off the sheet for this check is read as it stood before the check paid for anything.
  const unpaid = { ...ruleset, sheets: new Map(ruleset.sheets), penalties: new Map(ruleset.penalties) };
  if (purchase) onSpend!(purchase.key, purchase.live);
  // What the applied rows and entries cost (1.156), paid after any purchase and from what it left.
  // One that cannot be paid, or has nobody to persist the payment, applies nothing.
  const contextual: RulesetContextualItem[] = [];
  {
    const key = rulesetRollerKey(ruleset, request.who);
    const build = key ? ruleset.builds.get(key) : undefined;
    let live = key ? (purchase?.key === key ? purchase.live : ruleset.live[key]) : undefined;
    let paid = false;
    for (const item of contextualAsked) {
      if (!item.cost?.length) {
        contextual.push(item);
        continue;
      }
      if (!onSpend || !key || !build) continue;
      let next = live ?? {};
      let ok = true;
      for (const cost of item.cost) {
        // A pool pays or refuses; a track (1.218) is marked as far as it goes.
        const applied = applyRulesetSheetOp(
          definition,
          build,
          next,
          "track" in cost
            ? { op: "track", track: cost.track, by: cost.by }
            : { op: "spend", pool: cost.pool, amount: cost.amount },
        );
        if (!applied.ok) {
          ok = false;
          break;
        }
        next = applied.live;
      }
      if (!ok) continue;
      live = next;
      paid = true;
      contextual.push(item);
    }
    if (paid && key && live) onSpend!(key, live);
    if (contextual.length !== contextualAsked.length)
      effects = rulesetCheckEffectsFor(
        unpaid,
        target,
        request.who,
        contextual.map((item) => item.source),
        request.against,
        isAttack,
      );
  }
  const contextualCheck = rulesetContextualCheck(contextual);
  // The best rating in place of the asked one (1.217), on a skill check: never lower than it.
  // Every skill the roller has counts, their row checks (1.161) among them.
  if (contextualCheck?.best && target?.type === "skill") {
    const roller = request.who
      ? unpaid.sheets.get(rulesetNamedKey(unpaid, request.who))
      : ((unpaid.playerKey ? unpaid.sheets.get(unpaid.playerKey) : undefined) ?? unpaid.blank);
    if (roller) {
      const ratings = [modifier, ...Object.values(roller.skillMods)].filter(Number.isFinite);
      modifier = ratings.length > 0 ? Math.max(...ratings) : 0;
    }
  }
  // The effects' own dice are never the check's: the sighted pool spent its d20s for the check alone.
  const boost = rollRulesetCheckModifiers(effects.modifiers, rollDieSecurely, (ref) =>
    rulesetCheckValueFor(unpaid, ref, request.who),
  ).total;
  const besides = (purchase?.bought.dice ?? 0) + (contextualCheck?.dice ?? 0);
  const boughtDice = buyDice((more) =>
    rulesetPoolSize(definition, {
      ...(resolution.kind === "symbol-pool" ? symbolRatings : {}),
      modifier: modifier + penalty + adjust + boost,
      bonusDice: request.bonusDice,
      gear: request.gear,
      upgradeOwn: request.upgradeOwn,
      bought: besides + more,
    }),
  );
  // A standing re-throw the Game Master named. It costs nothing, so it needs no persisting caller;
  // beside one that was bought, the wider of the two is the one thrown.
  const standing = rulesetStandingReroll(definition, request.reroll);
  if (request.reroll && !standing) {
    logger.debug("[game/skill-check] No re-throw named %s in ruleset %s; ignoring it", request.reroll, definition.id);
  }
  const reroll = widerReroll(purchase?.bought.reroll, standing);
  const lowest = (a: number | undefined, b: number | undefined) =>
    a === undefined ? b : b === undefined ? a : Math.min(a, b);
  const boughtHere = {
    ...(purchase?.bought ?? {}),
    ...(boughtDice > 0 ? { dice: (purchase?.bought.dice ?? 0) + boughtDice } : {}),
  };
  const bought =
    purchase || reroll || contextualCheck || boughtDice > 0
      ? {
          ...boughtHere,
          ...(reroll ? { reroll } : {}),
          ...(contextualCheck
            ? {
                ...(contextualCheck.dice || boughtHere.dice
                  ? { dice: (boughtHere.dice ?? 0) + (contextualCheck.dice ?? 0) }
                  : {}),
                ...(contextualCheck.successes || purchase?.bought.successes
                  ? { successes: (purchase?.bought.successes ?? 0) + (contextualCheck.successes ?? 0) }
                  : {}),
                ...(lowest(purchase?.bought.double, contextualCheck.double) !== undefined
                  ? { double: lowest(purchase?.bought.double, contextualCheck.double) }
                  : {}),
                ...(lowest(purchase?.bought.explode, contextualCheck.explode) !== undefined
                  ? { explode: lowest(purchase?.bought.explode, contextualCheck.explode) }
                  : {}),
                ...(contextualCheck.cancel === false ? { cancel: false as const } : {}),
              }
            : {}),
        }
      : undefined;
  // What the record may say about `with=`: the ability's own label, and only when the swap
  // happened. An ability check has no other ability to swap in, and an unknown name was ignored.
  // On an ability check it is the second ability added, which is only ever set where the ruleset adds two.
  const swapped = target?.withAbility
    ? definition.sheet.abilities.find((ability) => ability.id === target.withAbility)?.label
    : undefined;
  const applied = {
    ...(swapped ? { withAbility: swapped } : {}),
    // What it was made for (1.752), kept on the record so a reload reads the same changes.
    ...(target?.purpose ? { purpose: target.purpose } : {}),
    // Said even on a summed check, where it is also inside `modifier`: "-2 because you are Wounded"
    // is not something a player can read out of one number.
    // A push (1.826) throws the earlier roll's own dice again, so nothing moved its count.
    ...(penalty !== 0 && !request.pushOf ? { penalty } : {}),
    ...(adjust !== 0 && !request.pushOf ? { adjust } : {}),
    ...(purchase?.spent ? { spent: purchase.spent } : {}),
    ...(purchase?.used ? { used: purchase.used } : {}),
  };
  // The injected d20 (tests, the sighted pool) stands in only where a d20 is what is rolled, and never
  // for the plot die (1.822): that one is thrown beside the check, so it is not one of the check's dice.
  const rollDie = (sides: number, beside?: "plot") =>
    sides === 20 && rollD20 && !beside ? rollD20() : rollDieSecurely(sides);
  // Named when it changed anything this ruleset reads: a number, or a lean where it rolls twice.
  const leans = resolution.kind === "dice-sum" && resolution.advantage;
  const from = [
    ...new Set([
      ...effects.modifiers.map((entry) => entry.from),
      ...(leans ? [...effects.advantage, ...effects.disadvantage] : []),
      // What the Game Master applied and the roll took (1.156), said even where it only moved dice.
      ...contextual.filter((item) => item.check).map((item) => item.name),
    ]),
  ];
  const effected = {
    ...(boost !== 0 && !request.pushOf ? { effects: boost } : {}),
    ...(from.length > 0 ? { from } : {}),
  };

  if (resolution.kind === "dice-pool") {
    // The DC is a count of successes, so its ceiling is what the largest roll could count. Clamped
    // rather than refused:
    // the sighted pool's own bound is applied before any ruleset is loaded, so this is the only
    // place that knows what this ruleset's ceiling is.
    const dc = Math.min(rulesetPoolMaxSuccesses(resolution), Math.max(1, Math.round(askedDc)));
    // The target read off the roller's sheet, and the stance the check's skill is in (1.137).
    const sheetTarget = resolution.target.from
      ? rulesetCheckValueFor(unpaid, resolution.target.from, request.who)
      : undefined;
    // A row check takes its list's stance (1.212).
    const stance = target?.type === "skill" ? rulesetCheckStance(ruleset.definition, target.id) : undefined;
    // The per-die target the ladder means, where the Game Master did not set one: the named step's,
    // or else the one step that needs exactly this many successes. A ladder step that names no
    // target leaves the ruleset's default.
    const ladderTarget =
      request.threshold === undefined
        ? step && "successes" in step
          ? step.target
          : rulesetLadderTargetFor(definition, dc)
        : undefined;
    const rolled = rollDicePoolCheck(
      definition,
      {
        // Dice off the pool. The roller clamps into `pool`, so a large penalty stops at `pool.min`
        // rather than at no dice at all, which is the ruleset's own floor for an empty pool.
        modifier: modifier + penalty + adjust + boost,
        required: dc,
        isSave,
        threshold:
          untrained === "harder"
            ? (request.threshold ?? ladderTarget ?? resolution.target.default) + 1
            : (request.threshold ?? ladderTarget),
        bonusDice: request.bonusDice,
        explode: request.explode,
        double: request.double,
        hunger: request.hunger,
        // Dice groups (1.826) need the ability's own dice apart from the rest of the pool.
        ...(resolution.groups && rollerSheet
          ? { ability: rulesetSymbolPoolRatings(definition, rollerSheet, target).ability, gear: request.gear }
          : {}),
        ...(request.pushOf ? { pushOf: request.pushOf } : {}),
        ...(sheetTarget !== undefined ? { sheetTarget } : {}),
        ...(stance ? { stance: stance.count } : {}),
        ...(bought ? { bought } : {}),
      },
      rollDie,
    );
    return {
      skill: request.skill,
      dc,
      // The sheet's number bought the dice; nothing is added to the count of successes.
      modifier: 0,
      resolution: "successes",
      ...rolled,
      // The roller reports 0 where nothing was added; a record says nothing about that.
      bonusDice: rolled.bonusDice || undefined,
      autoSuccesses: rolled.autoSuccesses || undefined,
      rerolled: rolled.rerolled || undefined,
      // A face is said only where the check moved it off the ruleset's own, so a record of an ordinary
      // roll reads exactly as it always has.
      explodeFrom: rolled.explodeFrom !== resolution.explode?.from ? rolled.explodeFrom : undefined,
      doubleFrom: rolled.doubleFrom !== resolution.double?.from ? rolled.doubleFrom : undefined,
      complication: rolled.complication || undefined,
      exact: rolled.exact || undefined,
      exactLabel: rolled.exact && resolution.exact ? resolution.exact.label : undefined,
      hungerLabel: rolled.hunger && resolution.hunger ? resolution.hunger.label : undefined,
      // Named only when it was the standing one that was thrown, and it actually threw something.
      reroll: standing && reroll === standing && rolled.rerolled > 0 ? standing.id : undefined,
      ...applied,
      ...effected,
      ...who,
    };
  }

  if (resolution.kind === "roll-against") {
    // Against the sheet's number (1.139): the sheet's number, with wounds, adjustments and what the
    // character's conditions and items add, is the target. A named step may divide it, and `dc` moves
    // it after that; `bonus=` is tens dice where the ruleset has them.
    const divide = step && "divide" in step ? step.divide : undefined;
    const rolled = rollAgainstCheck(
      definition,
      {
        modifier: modifier + penalty + adjust + boost,
        dc:
          request.target !== undefined
            ? request.target - Math.round(modifier + penalty + adjust + boost)
            : Math.max(-1000, Math.min(1000, Math.round(askedDc))),
        ...(divide && request.target === undefined ? { divide } : {}),
        isSave,
        tens: request.bonusDice,
      },
      rollDie,
    );
    const { target: aimed, against, tens, ...roll } = rolled;
    return {
      skill: request.skill,
      // The record's difficulty is the number the roll was read against, which is what a reader needs.
      dc: aimed,
      modifier: 0,
      resolution: "sum",
      ...roll,
      against,
      ...(tens ? { tens } : {}),
      ...applied,
      ...effected,
      ...who,
    };
  }

  if (resolution.kind === "dice-highest") {
    // Keep the highest (1.138). The DC is what the kept dice must reach, so it is held to what they
    // can show; the sheet's number, its wounds and what it adjusts are the number of dice.
    const dc = Math.min(resolution.keep * resolution.die.sides, Math.max(1, Math.round(askedDc)));
    const rolled = rollDiceHighestCheck(
      definition,
      {
        modifier: modifier + penalty + adjust + boost,
        dc,
        isSave,
        bonusDice: request.bonusDice,
        dark: request.darkDice,
        ...(bought?.dice ? { bought: { dice: bought.dice } } : {}),
      },
      rollDie,
    );
    const { dark, darkHighest, zero, bonusDice, ...roll } = rolled;
    return {
      skill: request.skill,
      dc,
      // The sheet's number bought the dice; nothing is added to the kept die.
      modifier: 0,
      resolution: "sum",
      ...roll,
      highest: resolution.keep,
      ...(resolution.dark?.outcome === "light" ? { darkOutcome: "light" as const } : {}),
      ...(zero ? { zeroDice: true } : {}),
      ...(bonusDice ? { bonusDice } : {}),
      ...(dark > 0
        ? {
            dark,
            ...(resolution.dark ? { darkLabel: resolution.dark.label } : {}),
            ...(darkHighest ? { darkHighest } : {}),
          }
        : {}),
      ...applied,
      ...effected,
      ...who,
    };
  }

  if (resolution.kind === "symbol-pool") {
    const dc = Math.min(resolution.difficulty.max, Math.max(0, Math.round(askedDc)));
    const rolled = rollSymbolPoolCheck(
      definition,
      {
        ...symbolRatings,
        difficulty: dc,
        upgrades: request.upgrades,
        setback: request.setback,
        upgradeOwn: request.upgradeOwn,
        isSave,
        bonusDice: symbolRatings.bonusDice + penalty + adjust + boost + (request.bonusDice ?? 0),
        ...(bought?.dice ? { bought: { dice: bought.dice } } : {}),
      },
      rollDie,
    );
    return { skill: request.skill, dc, modifier: 0, resolution: "sum", ...rolled, ...applied, ...effected, ...who };
  }

  const { sides, count } = resolution.dice;
  // A flat modifier on the roll, which is what a penalty IS in a summed system, so it belongs in
  // the number the record adds up rather than beside it.
  const summed = modifier + penalty + adjust + boost;
  // The Game Master's `mode=` and what leans the character's own roll, cancelling out together.
  const mode = rulesetCheckRollMode(request, effects);
  // Floors under the check (1.418): Reliable Talent's 10, Indomitable Might's Strength score.
  const floors = isSave ? { from: [] } : rulesetCheckFloorsFor(unpaid, request, target, effects);
  const rolled = rollDiceSumCheck(
    definition,
    {
      modifier: summed,
      dc: askedDc,
      isSave,
      advantage: mode === "advantage",
      disadvantage: mode === "disadvantage",
      preRolled:
        sides === 20 && count === 1 && !resolution.dice.faces && !resolution.openEnded
          ? submittedCheckFace(request, issued)
          : undefined,
      ...("faceFloor" in floors && floors.faceFloor !== undefined ? { faceFloor: floors.faceFloor } : {}),
      ...("totalFloor" in floors && floors.totalFloor !== undefined ? { totalFloor: floors.totalFloor } : {}),
      plot: request.plot,
      shift: request.shift,
    },
    rollDie,
  );
  const floored = floors.from.filter((name) => !effected.from?.includes(name));
  const { plot, ...summedRoll } = rolled;
  return {
    skill: request.skill,
    dc: askedDc,
    // The plot die's bonus (1.822) is added like any other number, so the record's dice and modifier
    // still add up to its total; the die itself is said apart, not as one of the rolls.
    modifier: summed + (plot?.bonus ?? 0),
    resolution: "sum",
    ...summedRoll,
    ...(plot
      ? {
          plotFace: plot.face,
          ...(plot.symbol ? { plotSymbol: plot.symbol } : {}),
          ...(plot.bonus ? { plotBonus: plot.bonus } : {}),
          plotLabel: plot.label,
        }
      : {}),
    ...applied,
    ...effected,
    ...(floored.length ? { from: [...(effected.from ?? []), ...floored] } : {}),
    ...who,
  };
}

/** The dice of rolls that were bought anew: the Engine's own, whatever a pool of dice had been handed out. */
const thrownAgain = new WeakSet<readonly number[]>();

/**
 * A check with what the ruleset's `buys` and `marks` do around it (1.880): dice paid for before the throw, a failed
 * roll bought up or thrown again after it, and then what the roll itself writes on the roller's sheet. The sheet moves
 * only for a caller that keeps it, and only for a party member; everybody else's check is the plain one.
 */
function resolveRulesetCheckAndSheet(
  ruleset: SkillCheckRulesetContext,
  request: SkillCheckRequest,
  rollD20?: () => number,
  onSpend?: SheetSpend,
  issued?: IssuedCheckDice,
): SkillCheckResult {
  const target = rulesetCheckTargetFor(ruleset, request.skill, request.who, request.withAbility, request.purpose);
  // The dice and bands this check is really rolled with (1.140).
  const definition = rulesetDefinitionForCheck(
    ruleset.definition,
    rulesetCheckOverride(
      ruleset.definition,
      target,
      (ref) => (rulesetCheckValueFor(ruleset, ref, request.who) ?? 0) !== 0,
    ),
  );
  const key = rulesetRollerKey(ruleset, request.who);
  const build = key ? ruleset.builds.get(key) : undefined;
  // What they wear may raise a counter's maximum.
  const items = key ? ruleset.items.get(key) : undefined;
  const { marks, buys: sold } = definition.resolution;
  // A roll made again is the first one's: nothing is bought for it or marked by it.
  if (!onSpend || !key || !build || (request.pushOf && !request.pushOf.paid) || !(marks || sold))
    return (
      request.pushOf?.paid ?? request.rolled ?? resolveRulesetSkillCheck(ruleset, request, rollD20, onSpend, issued)
    );
  let live: RulesetLiveState = ruleset.live[key] ?? {};
  // A roll bought again is thrown with the numbers of the first, whatever its price was taken from.
  const first = { sheets: new Map(ruleset.sheets), penalties: new Map(ruleset.penalties) };
  const kept: SheetSpend = (who, now, ended) => {
    if (who === key) live = now;
    // What the roll itself spends starts from what was paid here.
    ruleset.live = { ...ruleset.live, [who]: now };
    onSpend(who, now, ended);
  };
  const check = target ? { type: target.type, id: target.id } : {};
  /** Moves one counter of the sheet; what it stands at now, or null where it could not be moved. */
  const move = (rule: { track?: string; pool?: string; goes: "up" | "down" }, amount: number, whole: boolean) => {
    if (whole) {
      const { tracks, pools } = readRulesetLive(definition, build, live, items);
      const track = tracks.find((entry) => entry.id === rule.track);
      const pool = pools.find((entry) => entry.key === rule.pool);
      if (track && (rule.goes === "down" ? track.value - amount < track.min : track.value + amount > track.max))
        return null;
      if (pool && rule.goes === "up" && pool.value + amount > pool.max - pool.sealed) return null;
      if (!track && !pool) return null;
    }
    const applied = applyRulesetSheetOp(
      definition,
      build,
      live,
      rule.track !== undefined
        ? { op: "track", track: rule.track, by: rule.goes === "up" ? amount : -amount }
        : { op: rule.goes === "up" ? "restore" : "spend", pool: rule.pool!, amount },
      undefined,
      items,
    );
    if (!applied.ok) return null;
    kept(key, applied.live, applied.ended);
    return applied.now;
  };
  const bought: string[] = [];
  const buys = rulesetCheckBuys(definition, check, request.buy, readRulesetLive(definition, build, live, items).states);
  /** What was asked for on the sheet has been had. */
  const had = (buy: (typeof buys)[number]) => {
    if (!buy.asked) return;
    const state = definition.sheet.live.states.find((one) => one.id === buy.asked!.state);
    if (!state) return;
    const back = applyRulesetSheetOp(
      definition,
      build,
      live,
      { op: "state", state: state.id, value: rulesetStateDefault(state) },
      undefined,
      items,
    );
    if (back.ok) kept(key, back.live);
  };
  const throwsPool = ["dice-pool", "dice-highest", "symbol-pool"].includes(definition.resolution.kind);
  let dice = 0;
  const buyDice = (size: (bought: number) => number) => {
    for (const buy of throwsPool ? buys : []) {
      // Dice the largest pool has no room for are not sold.
      if (buy.dice === undefined || size(dice + buy.dice) - size(dice) < buy.dice) continue;
      const paid = move(buy, buy.cost, true);
      if (paid === null) continue;
      dice += buy.dice;
      had(buy);
      bought.push(`${buy.label} (${paid})`);
    }
    return dice;
  };
  const paidLate = request.pushOf?.paid;
  let result: SkillCheckResult = paidLate
    ? { ...paidLate, skill: request.skill, ...(request.who ? { who: request.who } : {}) }
    : (request.rolled ?? resolveRulesetSkillCheck(ruleset, request, rollD20, kept, issued, buyDice));
  for (const buy of buys) {
    if (result.automatic || (result.success && bought.length)) break;
    // The sheet's own "on the next failed roll" waits for one; only who names the buy pays to better a roll that made it.
    if (result.success && !rulesetBuysNamed(definition, request.buy).includes(buy)) continue;
    if (buy.bonus !== undefined) {
      const up = rulesetRollBoughtUp(definition, result, buy.bonus, buy.most);
      const paid = up && move(buy, buy.cost * up.times, true);
      if (!up || paid === null) continue;
      result = up.result;
      had(buy);
      bought.push(`${buy.label}${up.times > 1 ? `, ${up.times} times` : ""} (${paid})`);
    } else if (buy.reroll) {
      // One is what is offered once a failure was told.
      for (let times = 0; times < (paidLate ? 1 : buy.most) && !result.success; times++) {
        const paid = move(buy, buy.cost, true);
        if (paid === null) break;
        // The new throw is the Engine's own: a die the player handed in was spent on the first.
        had(buy);
        const again = {
          ...request,
          preRolledD20: undefined,
          spend: undefined,
          useEntry: undefined,
          pushOf: undefined,
          rolled: undefined,
          // A roll that was told is thrown again as it was: at its own target, whatever the tag says of it.
          ...(paidLate?.against ? { target: paidLate.dc } : paidLate ? { dc: paidLate.dc } : {}),
          ...(paidLate && request.pushOf?.threshold !== undefined ? { threshold: request.pushOf.threshold } : {}),
        };
        result = resolveRulesetSkillCheck({ ...ruleset, ...first }, again, undefined, kept, undefined, () => dice);
        thrownAgain.add(result.rolls);
        bought.push(`${buy.label} (${paid})`);
      }
    }
  }
  // What the failure marked was marked when it was rolled.
  if (paidLate) return bought.length ? { ...result, bought: bought.join("; ") } : result;
  const before = readRulesetLive(definition, build, live, items).tracks;
  const fallen = rulesetCheckMarks(
    definition,
    check,
    result,
    request.stakes,
    rollDieSecurely,
    (track) => before.find((one) => one.id === track)?.value ?? 0,
  );
  /** What a mark could not take, a pool with less in it, is not lost either. */
  let lost = 0;
  const marked = fallen.flatMap(({ mark, amount }) => {
    const said = move(mark, amount, false);
    if (said !== null) lost = Math.max(lost, amount);
    return said ?? [];
  });
  // What they said they would pay and was not taken is said, or the story tells it as spent.
  if (!bought.length)
    for (const buy of rulesetBuysNamed(definition, request.buy))
      if (buys.includes(buy) && buy.dice === undefined)
        marked.push(`${buy.label} kept: ${result.success ? "the roll made it without" : "it was not enough"}`);
  // What was seen may be more than they can bear.
  if (target?.type === "save" && target.id === definition.cya?.dread?.save) {
    const taken = rulesetDreadTaken(definition, { build }, live, lost, rollDieSecurely);
    if (taken) {
      kept(key, taken.live);
      marked.push(...taken.said);
    }
  }
  return {
    ...result,
    ...(bought.length ? { bought: bought.join("; ") } : {}),
    ...(marked.length ? { marked: marked.join("; ") } : {}),
  };
}

/** How far back the narration is read for who a check that names nobody belongs to. */
const CHECK_ROLLER_REACH = 1200;

/** Where the last check tag in this text ends, or -1 when it has none. */
function lastCheckTagEnd(text: string): number {
  let end = -1;
  for (const match of text.matchAll(/\[skill_check\b[^\]]*\]/gi)) end = match.index + match[0].length;
  return end;
}

/**
 * When a check names nobody and the player has no card of their own, use the last party member
 * named between the previous check and this tag. If none appears there, look for the first name
 * after the tag up to the next check or paragraph break. If both searches fail, return undefined
 * so `rulesetCheckRollerRefused` can refuse the roll. When the player has their own card or there
 * is only one card, return undefined to leave the check with the player.
 */
export function inferRulesetCheckWho(
  ruleset: SkillCheckRulesetContext,
  content: string,
  span: { start: number; end: number },
): string | undefined {
  if (!ruleset.playerByPosition || ruleset.sheets.size < 2) return undefined;
  const keys = [...ruleset.sheets.keys()];
  // A card answers to its whole name and to each word of it no other card has.
  const owners = new Map<string, number>();
  for (const key of new Set([...keys, ...(ruleset.ambiguous ?? [])])) {
    for (const word of new Set(key.split(" "))) owners.set(word, (owners.get(word) ?? 0) + 1);
  }
  const callsFor = (key: string) => [
    key,
    ...key.split(" ").filter((word) => word.length >= 3 && !CARD_NAME_PARTICLES.has(word) && owners.get(word) === 1),
  ];
  // Tags are not narration: a name in another check's `who=` says nothing about this one.
  const named = (text: string, last: boolean): string | undefined => {
    const read = ` ${normalizeCharacterLookupName(text.replace(/\[[^\]]*\]/g, " "))} `;
    let best: { key: string; at: number } | undefined;
    for (const key of keys) {
      for (const call of callsFor(key)) {
        const at = last ? read.lastIndexOf(` ${call} `) : read.indexOf(` ${call} `);
        if (at >= 0 && (!best || (last ? at > best.at : at < best.at))) best = { key, at };
      }
    }
    return best?.key;
  };
  const before = content.slice(0, span.start);
  // The nearest mention wins, so the window only has to stop at the check before this one, and at
  // a reach no single action's telling needs.
  const from = Math.max(0, before.length - CHECK_ROLLER_REACH, lastCheckTagEnd(before));
  const after = content.slice(span.end);
  const stops = [after.indexOf("\n\n"), after.search(/\[skill_check\b/i)].filter((at) => at >= 0);
  const key =
    named(before.slice(from), true) ?? named(stops.length ? after.slice(0, Math.min(...stops)) : after, false);
  return key === undefined ? undefined : (ruleset.names?.get(key) ?? key);
}

/** Words a `who=` uses for the whole party, which is nobody's sheet. */
const WHOLE_PARTY_WORDS: ReadonlySet<string> = new Set(["party", "everyone"]);

/**
 * Whether a `who=` that picks out no card still reads as a party member: it says the party, or shares
 * a word of a member's name or nickname ("Pip" for two Pips, "Mars Hollow" for `Marigold "Mars"
 * Thimblewick`). Anybody else, "A Guard", is somebody outside the party.
 */
function whoReadsAsPartyMember(ruleset: SkillCheckRulesetContext, who: string): boolean {
  const words = normalizeCharacterLookupName(who)
    .split(" ")
    .filter((word) => word.length >= 2 && !CHARACTER_NAME_PARTICLES.has(word));
  if (words.some((word) => WHOLE_PARTY_WORDS.has(word))) return true;
  const cardWords = new Set([...ruleset.sheets.keys(), ...(ruleset.ambiguous ?? [])].flatMap((key) => key.split(" ")));
  return words.some((word) => cardWords.has(word));
}

/**
 * Whether a ruleset check is refused for want of one party member to roll it: its `who=` reads as a party member but
 * picks out no one card (a name or nickname several share, a name half-right, the party); or it names nobody where
 * nobody is the player's own and the party has several members. A `who=` naming somebody outside the party (an NPC) is
 * still rolled, on a plain die.
 * Never for a game with no party cards at all.
 */
export function rulesetCheckRollerRefused(ruleset: SkillCheckRulesetContext, who?: string): boolean {
  if (ruleset.sheets.size === 0) return false;
  if (who?.trim()) return !ruleset.sheets.has(rulesetNamedKey(ruleset, who)) && whoReadsAsPartyMember(ruleset, who);
  return !!ruleset.playerByPosition && ruleset.sheets.size >= 2;
}

/** Words beside the party's own that a group check may also use: "the whole party", "the entire group". */
const GROUP_CHECK_WORDS: ReadonlySet<string> = new Set([...WHOLE_PARTY_WORDS, "whole", "all", "entire", "group", "us"]);

/**
 * Whether a card's member is with the party and alive, by its normalized name: what the whole party
 * does (a group check, a story's exposure) is never done by one taken out of it or dead on their
 * sheet, as a whole-party sheet command passes them by.
 */
export function rulesetPartyMemberActive(ruleset: SkillCheckRulesetContext, key: string): boolean {
  const build = ruleset.builds.get(key);
  return (
    !ruleset.away?.has(key) &&
    !(build && rulesetSheetDead(ruleset.definition, build, ruleset.live[key], ruleset.items.get(key)))
  );
}

/**
 * The party members a group check rolls for, in party order. A ruleset check
 * whose `who=` names the whole party ("party", "everyone", "the whole party") is everyone's, each
 * on their own sheet, and the party succeeds when at least half of them do. Nobody who left the
 * party or is dead rolls or counts. Undefined for any other `who=`, and in a game with no party cards.
 */
export function rulesetGroupCheckRollers(ruleset: SkillCheckRulesetContext, who?: string): string[] | undefined {
  if (ruleset.sheets.size === 0 || !who?.trim()) return undefined;
  const words = normalizeCharacterLookupName(who)
    .split(" ")
    .filter((word) => word.length >= 2 && !CHARACTER_NAME_PARTICLES.has(word));
  if (!words.some((word) => WHOLE_PARTY_WORDS.has(word)) || !words.every((word) => GROUP_CHECK_WORDS.has(word))) {
    return undefined;
  }
  const rollers = [...ruleset.sheets.keys()]
    .filter((key) => rulesetPartyMemberActive(ruleset, key))
    .map((key) => ruleset.names?.get(key) ?? key);
  // A party with nobody left to roll is no group: the check is refused for want of a roller, never "0 of 0 passed".
  return rollers.length > 0 ? rollers : undefined;
}

/** A group check rolled: each member's own result, who could not attempt it, and the party's outcome. */
export interface RulesetGroupCheck {
  results: SkillCheckResult[];
  /** Members the ruleset does not let attempt it untrained. Each counts as a failure. */
  untrained: string[];
  passed: number;
  success: boolean;
}

/**
 * Roll a group check: every member rolls on their own sheet, and the party succeeds when at least
 * half of them pass, as the 5e SRD's group check does. Nothing a single roller brought is shared: no
 * die the player threw and no purchase is spent on everyone's roll.
 */
export function resolveRulesetGroupCheck(
  context: SkillCheckModifierContext,
  request: SkillCheckRequest,
  members: readonly string[],
  rollD20?: () => number,
  /** Keeps what each member's own roll writes on their sheet (1.880). */
  onSpend?: SheetSpend,
): RulesetGroupCheck {
  const { preRolledD20: _die, spend: _spend, buy: _buy, useEntry: _use, ...shared } = request;
  const results: SkillCheckResult[] = [];
  const untrained: string[] = [];
  for (const member of members) {
    const one = { ...shared, who: member };
    if (context.ruleset && rulesetRefusesUntrained(context.ruleset, one)) untrained.push(member);
    else results.push(resolveSkillCheckWithContext(context, one, rollD20, onSpend));
  }
  const passed = results.filter((result) => result.success).length;
  return { results, untrained, passed, success: members.length > 0 && passed * 2 >= members.length };
}

/** The visible line that says how a group check came out for the whole party. */
export function rulesetGroupCheckLine(request: SkillCheckRequest, group: RulesetGroupCheck): string {
  const count = group.results.length + group.untrained.length;
  const against = request.dc !== undefined ? ` against ${request.dc}` : "";
  return `(Group ${request.skill} check${against}: ${group.passed} of ${count} passed, so the party ${group.success ? "succeeds" : "fails"}.)`;
}

/** A group check as it is saved: each member's own record (an untrained one's ask with its reason),
 *  then the line with the party's outcome. */
export function serializeRulesetGroupCheck(
  request: SkillCheckRequest,
  group: RulesetGroupCheck,
  extras?: Parameters<typeof serializeSparseSkillCheckTag>[1],
): string {
  const records = group.results.map((result) => serializeResolvedSkillCheckTag(result));
  for (const member of group.untrained) {
    records.push(
      serializeSparseSkillCheckTag(
        { skill: request.skill, dc: request.dc, advantage: request.advantage, disadvantage: request.disadvantage },
        { ...(extras ?? {}), who: member, reason: "untrained" },
      ),
    );
  }
  return `${records.join(" ")} ${rulesetGroupCheckLine(request, group)}`;
}

/**
 * The d20 faces a check record written into this turn may stand on. In a ruleset game, only the
 * player's own and the ones a branch check rolled: the Game Master is told never to roll a check
 * with the dice tool, and a tool die is one it can throw again until the face suits it. Elsewhere the
 * tool's and the placeholders' d20s too, as the brief for those games asks.
 */
export function checkIssuedD20s(
  rulesetPinned: boolean,
  thrown: readonly number[],
  engineRolls: ReadonlyArray<{ notation: string; rolls: number[] }>,
): number[] {
  return rulesetPinned ? [...thrown] : [...thrown, ...engineIssuedD20Faces(engineRolls)];
}

/**
 * The d20 faces a player's own message threw for this turn, read off its `[dice: ...]` records:
 * `[dice: 1d20 = 14]`, or `[dice: 1d20+3 = 17 (14 +3)]` with the faces in brackets. A die of any
 * other size is no d20 a check could stand on.
 */
export function playerSubmittedD20Faces(content: string): number[] {
  const faces: number[] = [];
  for (const match of content.matchAll(/\[dice:\s*(\d*)d20([+-]\d+)?\s*=\s*(-?\d+)(?:\s*\(([^)\]]*)\))?/gi)) {
    const count = match[1] ? Number(match[1]) : 1;
    const thrown = match[4]
      ? match[4]
          .split(",")
          .map((part) => /^\s*(\d+)/.exec(part)?.[1])
          .map(Number)
      : count === 1 && !match[2]
        ? [Number(match[3])]
        : [];
    faces.push(...thrown.filter((face) => Number.isInteger(face) && face >= 1 && face <= 20));
  }
  return faces;
}

/** Only this claim's submitted actions count. Speaker labels, item results and older turns
 * may contain dice too. An unnamed check uses the host's card. */
export function submittedRoomTurn(policy: RoomGenerationPolicy, metadata: Record<string, unknown>) {
  const round = recordOrEmpty(recordOrEmpty(metadata.multiplayer).round);
  const byName = new Map<string, number[]>();
  let submitted = false;
  const moves: string[] = [];
  if (
    round.phase === "resolving" &&
    round.resolutionId === policy.operationId &&
    Array.isArray(round.requiredParticipantIds)
  ) {
    const actions = recordOrEmpty(round.submissions);
    for (const id of new Set(round.requiredParticipantIds)) {
      const player = policy.participants.find((p) => p.id === id);
      if (!player) continue;
      const action = recordOrEmpty(actions[player.id]);
      const text = !action.pass && typeof action.text === "string" ? action.text : "";
      if (text.trim()) moves.push(text.trimStart());
      submitted ||= /\[dice\b/i.test(text);
      const faces = playerSubmittedD20Faces(text);
      byName.set(normalizeCharacterLookupName(player.character ?? player.persona.name), faces);
      if (player.isHost) byName.set("", faces);
    }
  }
  // An OOC-only format is safe only when all non-passing players addressed the GM.
  const addressMode =
    moves.length && moves.every((text) => text.startsWith("[To the GM]"))
      ? ("gm" as const)
      : moves.some((text) => text.startsWith("[To the party]"))
        ? ("party" as const)
        : undefined;
  return { byName, submitted, addressMode };
}

/** The d20 faces the Engine itself threw this turn, from its own roll records (the dice tool, a
 *  roll placeholder). */
export function engineIssuedD20Faces(rolls: ReadonlyArray<{ notation: string; rolls: number[] }>): number[] {
  return rolls.filter((roll) => /^\s*\d*d20(?!\d)/i.test(roll.notation)).flatMap((roll) => roll.rolls);
}

/** Take these faces out of the dice issued for this turn, all or none. False, and nothing taken,
 *  when any of them is not there: it is not a die anybody but the Game Master threw. */
export function takeIssuedD20s(
  issued: number[],
  faces: readonly number[],
  byName?: ReadonlyMap<string, number[]>,
  who?: string,
): boolean {
  const key = byName && who?.trim() ? uniqueCardKeyFor(byName.keys(), who) : "";
  const own = key !== null ? byName?.get(key) : undefined;
  const remaining = own?.slice();
  const left = [...issued];
  for (const face of faces) {
    const personal = remaining?.indexOf(face) ?? -1;
    if (remaining && personal >= 0) {
      remaining.splice(personal, 1);
      continue;
    }
    const at = left.indexOf(face);
    if (at < 0) return false;
    left.splice(at, 1);
  }
  if (own && remaining) own.splice(0, own.length, ...remaining);
  issued.splice(0, issued.length, ...left);
  return true;
}

/** Whether a ruleset game rolls this tag: a `sum` check whose dice label, when the GM wrote one,
 *  is exactly what the ruleset throws for that mode. Anything else names another system. */
function isRulesetRollableSkillCheckTag(tag: SkillCheckTag, definition: RulesetDefinition): boolean {
  // A pool ruleset rolls every check it is asked for. The pool comes from the character sheet, so
  // a `dice=` or `resolution=` the model wrote from habit describes nothing the Engine has to
  // honour, and `mode=` names an advantage this kind does not have. All three are ignored, which
  // is safe here and nowhere else: the Engine is not guessing at the rules, it has them.
  if (definition.resolution.kind !== "dice-sum") return true;
  // Refused on purpose, exactly as `isEngineRollableSkillCheckTag` refuses it: a tag that declares
  // both modes names no roll, and the guide promises a check is never rolled with both at once.
  if (tag.advantage && tag.disadvantage) return false;
  if (tag.declaredResolution != null && tag.declaredResolution !== "sum") return false;
  if (tag.declaredDice == null) return true;
  const notation = parseDiceNotation(tag.declaredDice);
  if (!notation || notation.dice !== tag.declaredDice) return false;
  const { count, sides } = definition.resolution.dice;
  const sets = definition.resolution.advantage && (tag.advantage || tag.disadvantage) ? 2 : 1;
  return notation.sides === sides && notation.count === count * sets;
}

/** Whether a complete record says or asks for something only a ruleset's own roll can give: which
 * of two named dice led (1.821); a plot die asked for or shown (1.822); a band moved (1.823);
 * special dice in a pool (1.824); dice groups or a push (1.826). In a game with no ruleset such a
 * record is the model's claim, never the Engine's roll. A bare ask is not a claim: it carries no
 * numbers to keep. */
function claimsRulesetDice(tag: SkillCheckTag): boolean {
  const result = tag.resolvedResult;
  if (!result) return false;
  return (
    result.duality !== undefined ||
    !!tag.plot ||
    result.plotFace !== undefined ||
    tag.shift !== undefined ||
    result.shift !== undefined ||
    tag.hunger !== undefined ||
    result.hunger !== undefined ||
    tag.gear !== undefined ||
    !!tag.push ||
    result.groups !== undefined ||
    result.pushed !== undefined
  );
}

/** What a claim keeps, beside its dice, wherever it is written back as an ask: the system it named,
 *  so nothing later rolls another system's check as a d20. Every write-back in the tag pass uses it. */
function claimedSystem(tag: SkillCheckTag): { declaredResolution?: string } {
  return claimsRulesetDice(tag) && tag.declaredResolution ? { declaredResolution: tag.declaredResolution } : {};
}

/** Whether a complete tag's numbers are the ones this ruleset and this sheet would have produced.
 *  A GM that writes its own modifier has not rolled the character's check, however tidy the sum. */
function rulesetVouchesFor(ruleset: SkillCheckRulesetContext, tag: SkillCheckTag, requiresD20: boolean): boolean {
  // A check the ruleset rolls its own way (1.140) is audited under the resolution it actually rolls with,
  // not the ruleset's own: an override that adds two named dice (1.821) or a plot die (1.822) changes what
  // the record must carry, and the clauses below have to see it.
  const overridden = rulesetDefinitionForCheck(
    ruleset.definition,
    rulesetCheckOverride(
      ruleset.definition,
      rulesetCheckTargetFor(ruleset, tag.skill, tag.who, tag.withAbility, tag.purpose),
      (ref) => (rulesetCheckValueFor(ruleset, ref, tag.who) ?? 0) !== 0,
    ),
  );
  const resolution = overridden.resolution;
  // A pool is never vouched for. Its numbers are auditable, but a handful of dice has so many
  // consistent outcomes that an audit constrains nothing: the model could pick eight favourable
  // faces and count them correctly. So a pool check is always the Engine's own roll.
  // Nor keep-the-highest dice (1.138), for the same reason.
  if (resolution.kind !== "dice-sum" || (requiresD20 && resolution.dice.sides !== 20)) return false;
  // A ruleset with outcome bands is never vouched for either: the band a total lands in is the
  // Engine's to read, and a record that names none is not one it wrote.
  if (resolution.outcomes) return false;
  // Nor one whose faces are worth other numbers, roll on, or mark a face: the record a Game Master
  // writes cannot be audited against those (1.136).
  if (resolution.dice.faces || resolution.openEnded || resolution.unmodified) return false;
  // Rows the Game Master applies (1.156) change the roll and cost something: always the Engine's own.
  if (tag.apply?.length) return false;
  const result = tag.resolvedResult;
  if (!result || result.resolution !== "sum") return false;
  // Nor a check with two named dice (1.821) or a plot die (1.822): only the Engine's own throw can
  // say which die led or what the plot die showed, whatever the record claims.
  if (resolution.duality || tag.plot || result.duality != null || result.plotFace != null) return false;
  // Nor one whose critical is read off the dice's own total, or that asks to move a band (1.823).
  if (resolution.naturalTotal || tag.shift) return false;
  // Nor one that asks for special dice (1.824): those are a pool's, and a pool is the Engine's roll.
  if (tag.hunger != null) return false;
  // A check the character's conditions or items change is always the Engine's own: the Game Master
  // cannot have counted what it is not shown, and a bonus in dice has no one right number.
  const checked = rulesetCheckTargetFor(ruleset, tag.skill, tag.who, tag.withAbility, tag.purpose);
  const changed = rulesetCheckEffectsFor(ruleset, checked, tag.who, [], undefined, namesAttack(ruleset, checked, tag));
  if (
    changed.modifiers.length ||
    changed.advantage.length ||
    changed.disadvantage.length ||
    changed.fails.length ||
    changed.floors?.length
  ) {
    return false;
  }
  const { count, sides } = resolution.dice;
  if (result.rollMode !== "normal" && !resolution.advantage) return false;
  const sets = result.rollMode === "normal" ? 1 : 2;
  if (result.rolls.length !== count * sets || result.rolls.some((roll) => roll < 1 || roll > sides)) return false;
  // The die that counted has to be the one the mode keeps: the only set, or the higher or lower of two.
  const sum = (set: number[]) => set.reduce((total, roll) => total + roll, 0);
  const first = sum(result.rolls.slice(0, count));
  const kept =
    sets === 1
      ? first
      : result.rollMode === "advantage"
        ? Math.max(first, sum(result.rolls.slice(count)))
        : Math.min(first, sum(result.rolls.slice(count)));
  if (result.usedRoll !== kept) return false;
  // The sheet's own number PLUS what the roller's wounds take off it, because that is the one
  // number a summed check adds to the dice. A GM that wrote the unwounded modifier has not rolled
  // this character's check.
  const expected =
    rulesetCheckModifierFor(ruleset, tag.skill, tag.who, tag.withAbility) +
    rulesetCheckPenaltyFor(ruleset, tag.who) +
    rulesetCheckAdjustFor(ruleset, tag.skill, tag.who, tag.withAbility);
  if (result.modifier !== expected) return false;
  if (result.usedRoll + result.modifier !== result.total) return false;
  const target = rulesetCheckTargetFor(ruleset, tag.skill, tag.who);
  const policy = target?.type === "save" ? resolution.naturals.save : resolution.naturals.check;
  const single = count === 1;
  const autoSuccess = single && result.usedRoll === sides && (policy === "both" || policy === "max-only");
  const autoFailure = single && result.usedRoll === 1 && (policy === "both" || policy === "min-only");
  if (result.criticalSuccess !== autoSuccess || result.criticalFailure !== autoFailure) return false;
  return result.success === (autoSuccess ? true : autoFailure ? false : result.total >= result.dc);
}

/** A card's MRPG stats, in a game on MRPG classes without a ruleset; undefined otherwise. A card with no
 *  progression yet (no fight so far) gets the stats its first fight will give it: the same seed, tree
 *  picks and temperament, so a check before any fight never falls back to a Legacy sheet's numbers. */
function mrpgStatsOf(
  meta: Record<string, unknown>,
  card: Record<string, unknown> | null | undefined,
  preview?: { gameId: string; classic: ReadonlyMap<string, MarinaraCardClassic> },
) {
  const setup = (meta.gameSetupConfig ?? null) as { marinaraClasses?: unknown } | null;
  if (setup?.marinaraClasses !== true || meta.gameRuleset != null || !card) return undefined;
  const progression = readMarinaraCardProgression(card.marinara);
  if (progression) return progression.fallen ? undefined : progression.stats;
  const name = typeof card.name === "string" ? card.name.trim() : "";
  if (!preview || !name) return undefined;
  return createMarinaraCardProgression({
    gameId: preview.gameId,
    card: card as unknown as Parameters<typeof createMarinaraCardProgression>[0]["card"],
    temperament: (gameCardTemperament(card)?.initial ??
      partyTemperamentFallback(preview.gameId, name)) as MarinaraPartyTemperament,
    classic: preview.classic.get(normalizeCharacterLookupName(name)),
  }).stats;
}

/** What an attack's number is called: the target's armor and no difficulty ("DC 14" on the card of a sword's blow). */
export function rulesetDefenseLabel({ combat, sheet }: RulesetDefinition): string | undefined {
  const armor = combat?.defense;
  if (armor && "derived" in armor) return sheet.derived.find((one) => one.id === armor.derived)?.label;
  if (armor && "field" in armor) return sheet.fields.find((one) => one.id === armor.field)?.label;
  return undefined;
}

/** Roll one check against an already-loaded chat context. */
export function resolveSkillCheckWithContext(
  context: SkillCheckModifierContext,
  request: SkillCheckRequest,
  rollD20?: () => number,
  onSpend?: SheetSpend,
  issued?: IssuedCheckDice,
): SkillCheckResult {
  if (context.ruleset) {
    const told = rulesetStoryAttack(context.ruleset, request);
    const result = resolveRulesetCheckAndSheet(told.ruleset, told.request, rollD20, onSpend, issued);
    const label = told.atDefense && rulesetDefenseLabel(context.ruleset.definition);
    const { toldAttacks } = context.ruleset;
    const attack = toldAttacks ? rulesetAttackChecked(context.ruleset, request) : undefined;
    const key = rulesetRollerKey(context.ruleset, request.who);
    // The same number the prompt gave the Game Master for this hit, so that the player sees where the harm came from
    // (a longsword "hit for 11" with no dice shown).
    const damage =
      attack && key
        ? toldHitDamage(
            context.ruleset.definition,
            toldAttacks!,
            context.ruleset.names?.get(key) ?? key,
            attack,
            result,
          )
        : undefined;
    return {
      ...result,
      ...(label ? { dcLabel: label.slice(0, 40) } : {}),
      ...(damage ? { damage: damage.slice(0, 80) } : {}),
    };
  }
  const namedRoomCheck = !!context.roomCharacters && !!request.who;
  if (namedRoomCheck) {
    const key = uniqueCardKeyFor(context.roomCharacters!.keys(), request.who!);
    const named = key === null ? undefined : context.roomCharacters!.get(key);
    if (!named) throw new Error("The shared Game check has no unambiguous participant card.");
    // The named card's own MRPG stats, never the host's.
    context = { ...context, mrpgStats: undefined, ...named };
  }
  const skills = context.skills;
  const rawSkillMod = skills ? (skills[request.skill] ?? skills[request.skill.toLowerCase()]) : undefined;
  const skillMod = Number.isFinite(Number(rawSkillMod)) ? Number(rawSkillMod) : 0;

  // The Engine's own rules have no ladder to read a named difficulty off, so an ask with no number is
  // one nothing here can roll. Callers leave such a tag as written; this only guards the door.
  if (request.dc === undefined) throw new SkillCheckDifficultyError(request.skill);
  const attr = getGoverningAttribute(request.skill);
  const attrScore = readContextAttributeScore(context, attr);
  const attrMod = context.mrpgStats
    ? mrpgCheckModifier(context.mrpgStats[mrpgStatForSkill(request.skill)])
    : attrScore != null
      ? attributeModifier(attrScore)
      : 0;

  const result = resolveSkillCheck({
    skill: request.skill,
    dc: request.dc,
    skillModifier: skillMod,
    attributeModifier: attrMod,
    advantage: request.advantage,
    disadvantage: request.disadvantage,
    preRolledD20: submittedCheckFace(request, issued),
    rollD20,
  });
  return namedRoomCheck ? { ...result, who: request.who } : result;
}

/** Resolve a single check for a chat — the POST /game/skill-check body. */
export async function resolveChatSkillCheck(
  db: DB,
  chatId: string,
  request: SkillCheckRequest,
  rollD20?: () => number,
): Promise<SkillCheckResult> {
  const context = await loadSkillCheckModifierContext(db, chatId);
  // Only a name nobody answers to: a check naming nobody is the player's, as a roll they ask for is.
  if (context.ruleset && request.who?.trim() && rulesetCheckRollerRefused(context.ruleset, request.who)) {
    throw new SkillCheckRollerError(request.who.trim());
  }
  return resolveSkillCheckWithContext(context, request, rollD20);
}

/**
 * Whether a tag names a check this engine will roll.
 *
 * The same bounds the endpoint's schema enforces, so a tag the client would
 * have been unable to POST is left in the prose rather than resolved by a path
 * with looser rules.
 *
 * Exported because the one-request branch arm rolls its own matched check before
 * this function's own caller runs, and a second copy of these bounds is how the
 * two paths would start refusing different tags.
 */
export function isResolvableSkillCheckRequest(request: SkillCheckRequest, definition?: RulesetDefinition): boolean {
  if (!request.skill || request.skill.length > SKILL_CHECK_MAX_SKILL_LENGTH) return false;
  // A difficulty still only named, never read against a ladder, is not a number anything can roll.
  const dc = request.dc;
  if (dc === undefined) return false;
  const resolution = definition?.resolution;
  // A pool check's difficulty is a count of successes, not a target number, so the d20 bounds say
  // nothing about it: it can never need more successes than the largest roll could count.
  if (resolution?.kind === "dice-pool") {
    return Number.isInteger(dc) && dc >= 1 && dc <= rulesetPoolMaxSuccesses(resolution);
  }
  // A roll against the sheet's number takes `dc` as a move of that number (1.139), either way.
  if (resolution?.kind === "symbol-pool") return Number.isInteger(dc) && dc >= 0 && dc <= resolution.difficulty.max;
  if (resolution?.kind === "roll-against") return Number.isInteger(dc) && dc >= -100 && dc <= 100;
  // A ruleset's own difficulty ladder may reach past the Engine's d20 bounds in either direction.
  const ladder = resolution?.difficultyLadder.map((step) => step.dc) ?? [];
  const min = Math.min(SKILL_CHECK_MIN_DC, ...ladder);
  const max = Math.max(SKILL_CHECK_MAX_DC, ...ladder);
  return Number.isInteger(dc) && dc >= min && dc <= max;
}

export interface SkillCheckTagResolutionOptions {
  /** Loaded at most once, and only when at least one tag actually needs rolling. */
  loadContext: () => Promise<SkillCheckModifierContext>;
  rollD20?: () => number;
  /** Chat id for logging only. */
  chatId?: string;
  /**
   * True when the chat carries a `gameRuleset` pin. The context, which is where the ruleset
   * actually lives, is loaded lazily and only when a tag owes a roll; this hint is what lets a
   * ruleset game load it for a tag that LOOKS finished too, so the GM's own modifier is checked
   * against the sheet. Absent or false is `engine-legacy`.
   */
  rulesetPinned?: boolean;
  /**
   * The sighted pool, supplied only by generation post-processing, for the newly generated segment.
   * A record the model just wrote and a record read back out of a saved message are the same bytes,
   * so freshness is carried out of band, here. Every other caller passes nothing.
   */
  pool?: GameDicePoolSession;
  /**
   * The ruleset's catalog entries, fetched lazily and ONLY when a check in this reply names one
   * with `use=`: reading a catalog is file work that most turns never need. A caller that supplies
   * none, or one whose fetch fails, leaves the character as not having the entry, so the roll is
   * the one it would have been.
   */
  loadCatalogs?: () => Promise<RulesetCatalogEntriesById>;
  /**
   * The d20 faces somebody other than the Game Master threw for this turn: the player's own
   * `[dice: ...]` and the Engine's own rolls. Supplied by generation only.
   *
   * With this given, a sparse `rolls="N"` is the player's die only when N is one of these, and a
   * ruleset game's complete record is vouched for only when its dice are; each face answers one
   * check. Anything else the Engine rolls, so the Game Master cannot pick its own face. Absent,
   * every written die whose sums hold up is honoured, which is what a re-read of a saved turn
   * needs.
   */
  issuedD20s?: readonly number[];
  roomD20s?: ReadonlyMap<string, number[]>;
  /**
   * The Game Master's previous reply as saved, supplied by generation only. A `push="true"` check
   * (1.826) takes the dice it throws again from the record in it; with none, the check is rolled
   * afresh and nothing is pushed.
   */
  lastReply?: () => string | undefined;
  /**
   * The records a branch arm wrote earlier in this same turn, as written, each with how many times it
   * wrote it, supplied by generation only. Each is the Engine's own roll and is left exactly as it is.
   */
  engineRecords?: ReadonlyMap<string, number>;
  /** The faces those records' dice showed, as the branch arm put them into `issuedD20s`. */
  engineDice?: readonly number[];
  /** What the branch arm rolled, for what those attacks shot. They count nowhere else here. */
  branchResults?: readonly SkillCheckResult[];
  /** The earlier records a branch arm of this turn has already paid for or pushed. */
  pushesUsed?: Set<number>;
}

export interface SkillCheckTagResolution {
  content: string;
  /** Re-rolled checks whose outcome was not the one the model's own `result=` claimed; each has a
   *  correction line after its record. */
  corrected?: number;
  /** Newly rolled checks, for narration that must wait for these outcomes. */
  results?: SkillCheckResult[];
  /** How many tags this pass rewrote. */
  resolved: number;
  /** How many tags it left alone because the GM's own numbers held up. */
  trusted: number;
  /**
   * Every tag left standing, for any reason. `resolved + left` is every `[skill_check:]` in the
   * content, so a log line can account for all of them.
   */
  left: number;
  /**
   * How many tags were rewritten into their honest sparse form because the roll
   * could not happen at all. Counted inside `left` — they owe a roll still — and
   * non-zero only on the failure path.
   */
  sparse: number;
  /**
   * How many of those were not rolled because the character cannot attempt them untrained. Counted
   * inside `left` and `sparse` too, but they owe nothing: they are settled, and the narration should
   * say the character could not attempt them rather than leave the outcome open.
   */
  untrained?: number;
  /**
   * How many were not rolled because they pick out no one party member to roll them (`reason=
   * "unknown-roller"`), with the `who=` each wrote ("" for none). Counted inside `left` and `sparse`,
   * and settled like an untrained one: the Game Master names a party member and asks again.
   */
  unknownRoller?: { count: number; written: string[] };
  /**
   * How many pushes (1.826) found no roll to push and were settled with `reason="not-pushable"`.
   * Counted inside `left` and `sparse`, and settled: the earlier roll stands.
   */
  notPushable?: number;
  /**
   * The live sheet state after every purchase this pass paid for, when any did.
   *
   * Absent when nothing was bought, which is every game that does not use `spend=`. The caller
   * hands it to the sheet-command pass as the state THAT turn starts from, so one turn's dice and
   * its bookkeeping are applied in the order they happened: the points are gone before the
   * narration's own `[sheet: ...]` commands run.
   */
  live?: RulesetLiveStates;
  /** The counters those rolls brought to an end they stay at (1.880), by character, for the sheet-command pass. */
  ended?: EndedTracks;
}

/** The outcome a check tag's own `result=` claims: true for a success, false for a failure, undefined
 *  for none or one this cannot read. */
function claimedCheckOutcome(body: string): boolean | undefined {
  if (!/\bresult\s*=/i.test(body)) return undefined;
  const value = readGmTagAttributes(body)
    .find((attribute) => attribute.key.toLowerCase() === "result")
    ?.rawValue.replace(/^['"]|['"]$/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (value === "success" || value === "critical_success") return true;
  if (value === "failure" || value === "critical_failure") return false;
  return undefined;
}

/** The visible line that says a check came out unlike the outcome the model wrote. */
export function skillCheckCorrectionLine(result: SkillCheckResult, claimed: boolean): string {
  const whose = result.who ? `${result.who}'s ` : "";
  const numbers = result.resolution === "sum" ? ` (${result.total} against ${result.dc})` : "";
  const outcome = result.success ? "a success" : "a failure";
  return `(Correction: ${whose}${result.skill} check is ${outcome}${numbers}, not the ${claimed ? "success" : "failure"} first written. The Engine's roll stands.)`;
}

/**
 * An earlier turn as the Game Master reads it back: each check the Engine settled is a plain line
 * saying what it came to, not the record it was saved as. Models copied
 * the saved `rolls=`/`total=`/`result=` records into new turns, picking their own dice. A check still
 * owed is left as written, and so is anything that does not read as a check.
 */
export function checkRecordsAsHistoryNotes(content: string): string {
  if (!content || !/\[skill_check\b/i.test(content)) return content;
  return content.replace(createSkillCheckTagRegex(), (whole, body: string | undefined) => {
    const tag = parseSkillCheckTagBody(body ?? "");
    if (!tag) return whole;
    const who = tag.who?.trim();
    if (tag.resolvedResult) {
      return `(Engine roll${who ? ` for ${who}` : ""}: ${formatSkillCheckResultSummary(tag.resolvedResult)})`;
    }
    if (tag.reason === "untrained") {
      return `(Engine: ${who ? `${who}'s ` : ""}${tag.skill} check not rolled: untrained.)`;
    }
    if (tag.reason === "not-pushable") {
      return `(Engine: ${who ? `${who}'s ` : ""}${tag.skill} check not pushed: the last reply has no roll of it that can still be pushed.)`;
    }
    if (tag.reason === "unknown-roller") {
      return `(Engine: ${tag.skill} check not rolled: ${who ? `"${who}" does not name` : "it named no"} one party member.)`;
    }
    return whole;
  });
}

/**
 * Roll every `[skill_check:]` tag in a narration that still owes a real roll, and rewrite it in
 * place with the resolved form: a **sparse** tag (skill + DC, no numbers), or a **full** tag whose
 * plain-d20 arithmetic fails the audit, so an invented `rolls="7" total="19"` is never saved for
 * the next turn to read back as fact.
 *
 * Idempotent: what it writes parses back as an audited result. The one exception is a `dice-pool`
 * RULESET's check, whose numbers are never vouched for and would be rolled again; generation only
 * ever hands this function a freshly written segment. Pool systems (`resolution="successes"`,
 * non-d20 `dice=`), malformed ones included, are never audited and never rewritten, because the
 * engine does not implement those rules: `isEngineRollableSkillCheckTag` is asked before anything
 * is rolled.
 *
 * It does not throw. When the chat's modifiers cannot be loaded it writes the tags back SPARSE: the
 * ask the GM made stays and the model's numbers are dropped, so the client's own fallback can still
 * ask for the roll.
 */
export async function resolveSkillCheckTagsInContent(
  content: string,
  options: SkillCheckTagResolutionOptions,
): Promise<SkillCheckTagResolution> {
  if (!content || !/\[skill_check\b/i.test(content)) {
    return { content, resolved: 0, trusted: 0, left: 0, sparse: 0 };
  }

  const pending: Array<{
    start: number;
    end: number;
    request: SkillCheckRequest;
    tag: SkillCheckTag;
    /** Set only for a tag the pool spends for, carrying the body the audit reads. */
    poolBody?: string;
  }> = [];
  /** Records that stand, whose roll still moves the sheet: settled in reading order with the checks around them. */
  const standing: Array<{ start: number; end: number; text: () => string }> = [];
  /** Ruleset games only: tags whose fate depends on the ruleset, decided once it is loaded. */
  const deferred: Array<{ start: number; end: number; tag: SkillCheckTag }> = [];
  /** Live state after the purchases this pass paid for. Built up across the checks in one turn, so
   *  two checks that both spend from one pool cannot both see the value the turn started with. */
  let spentLive: RulesetLiveStates | null = null;
  /** The context's own live map moves with it, so a second check in the same turn spends from what
   *  the first one left rather than from the value the turn started with. */
  let spendContext: SkillCheckRulesetContext | null = null;
  const ended: EndedTracks = {};
  const onSpend: SheetSpend = (key, live, tracks) => {
    noteEndedTracks(ended, key, tracks);
    spentLive = { ...(spentLive ?? {}), [key]: live };
    if (!spendContext) return;
    spendContext.live = { ...spendContext.live, [key]: live };
    readSheetAgain(spendContext, key);
  };
  /** Set once a ruleset context is in hand, so every rewrite keeps the `who=` it rolled for. */
  // Starts from the hint, so a context that fails to load on ANY path (the pool's included) still
  // saves the sparse ask with the name it was for, instead of handing the check to the player.
  let keepWho = options.rulesetPinned === true;
  // The ask a rewrite keeps when the numbers go: who it was for, and the two per-check freedoms a
  // ruleset may grant. All three are only ever written by a ruleset game, so nothing else changes.
  // Only a SPARSE rewrite uses this: nothing was rolled, so the ask is all there is, and whoever
  // rolls it later should roll it as the Game Master set it. A resolved record is written from the
  // result instead, which holds what the roll actually applied: the ruleset's clamp of the
  // threshold and of the bonus dice, and the other ability only when the swap happened.
  const askExtras = (tag: SkillCheckTag) => {
    if (!keepWho) return undefined;
    const extras = {
      ...(tag.threshold != null && Number.isFinite(tag.threshold) ? { threshold: tag.threshold } : {}),
      ...(tag.who ? { who: tag.who } : {}),
      ...(tag.withAbility ? { with: tag.withAbility } : {}),
      ...(tag.purpose ? { for: tag.purpose } : {}),
      ...(tag.buy ? { buy: tag.buy } : {}),
      ...(tag.stakes ? { stakes: tag.stakes } : {}),
      ...(tag.bonusDice != null ? { bonus: tag.bonusDice } : {}),
      ...(tag.darkDice != null ? { dark: tag.darkDice } : {}),
      ...(tag.upgrades != null ? { upgrade: tag.upgrades } : {}),
      ...(tag.setback != null ? { setback: tag.setback } : {}),
      ...(tag.upgradeOwn != null ? { upgradeOwn: tag.upgradeOwn } : {}),
      ...diceAsk(tag),
      ...(tag.difficulty ? { difficulty: tag.difficulty } : {}),
      ...(tag.explode != null ? { explode: tag.explode } : {}),
      ...(tag.double != null ? { double: tag.double } : {}),
      ...(tag.reroll ? { reroll: tag.reroll } : {}),
    };
    return Object.keys(extras).length > 0 ? extras : undefined;
  };
  // A difficulty named by its ladder step is read here, once the ruleset is in hand, so everything
  // after this sees a number. Without the ruleset the ask keeps whatever `dc=` it wrote, which for a
  // tag that named only a step is none, and nothing rolls it.
  const toRequest = (tag: SkillCheckTag, definition?: RulesetDefinition): SkillCheckRequest =>
    readRulesetDifficulty(
      {
        skill: tag.skill,
        ...(tag.dc !== undefined ? { dc: tag.dc } : {}),
        ...(tag.difficulty ? { difficulty: tag.difficulty } : {}),
        ...(tag.explode != null ? { explode: tag.explode } : {}),
        ...(tag.double != null ? { double: tag.double } : {}),
        ...(tag.reroll ? { reroll: tag.reroll } : {}),
        advantage: tag.advantage,
        disadvantage: tag.disadvantage,
        preRolledD20: tag.preRolledD20,
        who: tag.who,
        withAbility: tag.withAbility,
        ...(tag.purpose ? { purpose: tag.purpose } : {}),
        ...(tag.buy ? { buy: tag.buy } : {}),
        ...(tag.stakes ? { stakes: tag.stakes } : {}),
        threshold: tag.threshold,
        bonusDice: tag.bonusDice,
        ...(tag.darkDice != null ? { darkDice: tag.darkDice } : {}),
        ...(tag.upgrades != null ? { upgrades: tag.upgrades } : {}),
        ...(tag.setback != null ? { setback: tag.setback } : {}),
        ...(tag.upgradeOwn != null ? { upgradeOwn: tag.upgradeOwn } : {}),
        ...diceAsk(tag),
        ...(tag.spend ? { spend: tag.spend } : {}),
        ...(tag.useEntry ? { useEntry: tag.useEntry } : {}),
        ...(tag.apply?.length ? { apply: tag.apply } : {}),
      },
      definition,
    );
  /** Pool checks the resolver could not roll, written back without the numbers they claimed. */
  const stripped: Array<{ start: number; end: number; replacement: string }> = [];
  // Pushes (1.826) that found no roll to push, settled with the reason on the ask.
  let notPushable = 0;
  const notPushableAsk = (tag: SkillCheckTag) =>
    serializeSparseSkillCheckTag(
      {
        skill: tag.skill,
        dc: tag.dc,
        advantage: tag.advantage,
        disadvantage: tag.disadvantage,
        declaredDice: tag.declaredDice,
        ...claimedSystem(tag),
      },
      { ...(askExtras(tag) ?? {}), reason: "not-pushable" },
    );
  let trusted = 0;
  let left = 0;

  /** Splice one replacement per pending tag, in reading order, keeping the prose between them. */
  const rewrite = (replace: (entry: (typeof pending)[number]) => string): string => {
    const edits = [
      ...pending.map((entry) => ({ start: entry.start, end: entry.end, text: () => replace(entry) })),
      ...stripped.map((entry) => ({ start: entry.start, end: entry.end, text: () => entry.replacement })),
      ...standing,
    ].sort((a, b) => a.start - b.start);
    let out = "";
    let cursor = 0;
    for (const edit of edits) {
      out += content.slice(cursor, edit.start) + edit.text();
      cursor = edit.end;
    }
    return out + content.slice(cursor);
  };

  /** What is left of the dice issued for this turn, spent one check at a time. */
  const issued = options.issuedD20s ? [...options.issuedD20s] : null;
  // What a branch arm rolled this turn answers its own check and no other, wherever in the reply
  // another tag sits, so its dice are spent before any tag is read. The arm names the faces it put in
  // the list, and each is taken on its own: one already gone does not keep the rest.
  if (issued) for (const face of options.engineDice ?? []) takeIssuedD20s(issued, [face]);
  // Each of its records is passed over as many times as the arm wrote it, and no more: a copy the
  // model wrote of the same text is read like any other written record.
  const engineRecords = new Map(options.engineRecords ?? []);
  /** The outcome each tag's own `result=` claimed, by where the tag starts, for the correction below. */
  const claims = new Map<number, boolean>();
  let corrected = 0;
  const results: SkillCheckResult[] = [];
  /** Records that held until a check before them moved the sheet, rolled again at their place. */
  let reread = 0;
  /** The record the Engine writes, and where its outcome is not the one the model wrote and narrated,
   *  a line saying so right after it. The narration is the model's and is not rewritten; the record and this
   *  line are the
   *  Engine's, and the next turn reads both. */
  const withCorrection = (entry: { start: number; end: number }, result: SkillCheckResult, record: string) => {
    const claimed = claims.get(entry.start);
    if (claimed === undefined || claimed === result.success) return record;
    corrected += 1;
    const note = skillCheckCorrectionLine(result, claimed);
    const after = content.slice(entry.end, entry.end + 2);
    return `${record}\n\n${note}${after === "" || after.startsWith("\n") ? "" : "\n\n"}`;
  };

  try {
    const regex = createSkillCheckTagRegex();
    for (let match = regex.exec(content); match; match = regex.exec(content)) {
      const claimed = claimedCheckOutcome(match[1] ?? "");
      if (claimed !== undefined) claims.set(match.index, claimed);
      let tag = parseSkillCheckTagBody(match[1] ?? "");
      // Not a check at all (no skill or DC) — leave whatever the model wrote.
      if (!tag) {
        left += 1;
        continue;
      }
      // A record a branch arm wrote this turn is the Engine's own roll: never rolled a second time.
      const written = engineRecords.get(match[0]) ?? 0;
      if (written > 0) {
        engineRecords.set(match[0], written - 1);
        trusted += 1;
        left += 1;
        continue;
      }
      // The sighted pool's attachment point
      // Placed BEFORE the two short-circuits below on purpose. A pool tag arrives either
      // complete (its own numbers, which are never believed) or sparse with a `rolls=` the
      // sparse path would otherwise adopt as a player-submitted die. Both readers return
      // before any injected roller for exactly the shape the pool prompt asks for, so a
      // branch placed after them would never run at all.
      if (options.pool && tag.poolDeclared && isEngineRollableSkillCheckTag(tag)) {
        const request = boundPoolCheckRequest(tag);
        if (request) {
          pending.push({
            start: match.index,
            end: match.index + match[0].length,
            request,
            tag,
            poolBody: match[1] ?? "",
          });
          continue;
        }
        // Unrollable, and written with `pool=`: whatever numbers it carries are a claim the
        // pool never validated, so the tag is written back without them rather than left as
        // the model wrote it. The ask survives; the claimed outcome does not.
        stripped.push({
          start: match.index,
          end: match.index + match[0].length,
          replacement: stripPoolClaims(match[1] ?? ""),
        });
        logger.debug(
          "[game/skill-check] Dropping the claims off an unrollable pool check for chat %s",
          options.chatId ?? "unknown",
        );
        left += 1;
        continue;
      }
      if (options.rulesetPinned) {
        deferred.push({ start: match.index, end: match.index + match[0].length, tag });
        continue;
      }
      // This game pins no ruleset, so a record that says what only a ruleset's roll can is the model's
      // claim: its numbers are dropped and the Engine rolls the check, or keeps only the ask where it
      // cannot roll it either, so the text saved does not read back as a result.
      if (claimsRulesetDice(tag)) {
        tag = { ...tag, resolvedResult: undefined, shift: undefined };
        if (!isEngineRollableSkillCheckTag(tag) || !isResolvableSkillCheckRequest(toRequest(tag))) {
          stripped.push({
            start: match.index,
            end: match.index + match[0].length,
            // The ask keeps the dice and the system it named, so nothing rolls it as a d20 later.
            replacement: serializeSparseSkillCheckTag(
              {
                skill: tag.skill,
                dc: tag.dc,
                advantage: tag.advantage,
                disadvantage: tag.disadvantage,
                declaredDice: tag.declaredDice,
                declaredResolution: tag.declaredResolution,
              },
              askExtras(tag),
            ),
          });
          left += 1;
          continue;
        }
      }
      // Only a ruleset's own condition or item fails a save without a roll, and this game pins none,
      // so a record that says so is the model's claim: the ask survives, the claimed outcome does not.
      // (A ruleset game decides it again from the sheet, which never vouches for a record with no dice.)
      if (claimsNoDice(tag)) {
        stripped.push({
          start: match.index,
          end: match.index + match[0].length,
          replacement: serializeSparseSkillCheckTag(
            { skill: tag.skill, dc: tag.dc, advantage: tag.advantage, disadvantage: tag.disadvantage },
            askExtras(tag),
          ),
        });
        left += 1;
        continue;
      }
      if (tag.resolvedResult) {
        trusted += 1;
        left += 1;
        continue;
      }
      // A system this engine does not implement — a success pool, or a die that is
      // not the d20 the resolver throws. Its numbers did not survive the audit (or
      // it never wrote any), but rolling a d20 here would not repair the tag, it
      // would replace the GM's rules with ours in the text about to be saved.
      if (!isEngineRollableSkillCheckTag(tag)) {
        logger.debug(
          "[game/skill-check] Leaving a check the engine does not roll for chat %s (resolution=%s dice=%s)",
          options.chatId ?? "unknown",
          tag.declaredResolution ?? "none",
          tag.declaredDice ?? "none",
        );
        left += 1;
        continue;
      }
      // A difficulty named by its ladder step, with no number beside it, needs a ruleset's ladder to
      // mean anything, and this game has none. Left exactly as written.
      if (tag.dc === undefined) {
        logger.debug(
          "[game/skill-check] Leaving a check that names only a difficulty unresolved for chat %s",
          options.chatId ?? "unknown",
        );
        left += 1;
        continue;
      }
      const request: SkillCheckRequest = {
        skill: tag.skill,
        dc: tag.dc,
        advantage: tag.advantage,
        disadvantage: tag.disadvantage,
        preRolledD20: tag.preRolledD20,
        ...(options.roomD20s && tag.who ? { who: tag.who } : {}),
      };
      if (!isResolvableSkillCheckRequest(request)) {
        logger.debug(
          "[game/skill-check] Leaving out-of-bounds check tag unresolved for chat %s (dc=%d)",
          options.chatId ?? "unknown",
          tag.dc,
        );
        left += 1;
        continue;
      }
      pending.push({ start: match.index, end: match.index + match[0].length, request, tag });
    }

    let loadedContext: SkillCheckModifierContext | null = null;
    if (deferred.length > 0) {
      try {
        loadedContext = await options.loadContext();
      } catch (err) {
        // The ruleset could not be loaded, so nothing can vouch for these tags. Every check the
        // ruleset might have rolled goes back sparse through the catch below; a tag that names
        // another system outright is left exactly as written.
        for (const entry of deferred) {
          // One that claims what only a ruleset's roll can give is not left: it goes back as an ask.
          if (
            entry.tag.declaredResolution != null &&
            entry.tag.declaredResolution !== "sum" &&
            !claimsRulesetDice(entry.tag)
          ) {
            left += 1;
          } else {
            pending.push({ start: entry.start, end: entry.end, request: toRequest(entry.tag), tag: entry.tag });
          }
        }
        keepWho = true;
        throw err;
      }
      // A check that names an entry needs the ruleset's catalogs, and nothing else on this path
      // does, so they are fetched here and only here. A failure costs the effect, never the turn.
      if (
        loadedContext.ruleset &&
        options.loadCatalogs &&
        deferred.some((entry) => entry.tag.useEntry || entry.tag.apply?.length)
      ) {
        try {
          loadedContext.ruleset.catalogs = await options.loadCatalogs();
        } catch (err) {
          logger.warn(err, "[game/skill-check] Could not read the catalogs for chat %s", options.chatId ?? "unknown");
        }
      }
      const ruleset = loadedContext.ruleset;
      spendContext = ruleset ?? null;
      keepWho = !!ruleset;
      for (const entry of deferred) {
        let { tag } = entry;
        // A check that names nobody, where nobody is the player's own card, is rolled for the party
        // member the narration gives it to, and the record says so.
        const inferredWho = ruleset && !tag.who ? inferRulesetCheckWho(ruleset, content, entry) : undefined;
        if (inferredWho) tag = { ...tag, who: inferredWho };
        // A push (1.826) written with no difficulty is rolled against the one of the roll it pushes.
        if (ruleset && tag.push && tag.dc === undefined && !tag.difficulty) {
          const earlier = rulesetPushableRoll(ruleset.definition, tag, options.lastReply?.(), rulesetRollerOf(ruleset));
          if (earlier?.dc !== undefined) tag = { ...tag, dc: earlier.dc };
        }
        // A: a push (1.826) that finds no roll to push is settled here, before anything could roll it
        // afresh or leave it as an ask the client cannot send: a whole-party push among them, since no
        // one record is the party's.
        if (
          ruleset &&
          tag.push &&
          !tag.resolvedResult &&
          rulesetTakesPush(ruleset.definition, tag) &&
          (tag.reason === "not-pushable" ||
            !rulesetPushableRoll(ruleset.definition, tag, options.lastReply?.(), rulesetRollerOf(ruleset)))
        ) {
          stripped.push({
            start: entry.start,
            end: entry.end,
            replacement: notPushableAsk(tag),
          });
          notPushable += 1;
          left += 1;
          continue;
        }
        const request = fillRulesetDifficulty(ruleset, toRequest(tag, ruleset?.definition));
        // A record claiming a save failed without a roll carries no dice to vouch for and a label no
        // ruleset throws, so it is always the Engine's to decide again from the sheet.
        const claimsNoRoll = claimsNoDice(tag);
        const rollable = !!ruleset && isRulesetRollableSkillCheckTag(tag, rolledBy(ruleset, request));
        // The numbers must be the sheet's, and the dice somebody else's: the player's, or the Engine's.
        // A check with no one party member to roll it is refused below, whatever it carries: a flat die
        // is not the roll the story asked of a hero.
        // A check the whole party makes is rolled for each of them below, whatever it carries.
        const group = !!ruleset && rollable && !!rulesetGroupCheckRollers(ruleset, tag.who);
        const noRoller = !!ruleset && !group && rollable && rulesetCheckRollerRefused(ruleset, tag.who);
        const refused = !!ruleset && !group && rulesetRefusesUntrained(ruleset, request);
        const vouched =
          !!ruleset &&
          !noRoller &&
          !group &&
          !refused &&
          rulesetVouchesFor(ruleset, tag, issued !== null) &&
          (!issued || takeIssuedD20s(issued, tag.resolvedResult!.rolls, options.roomD20s, tag.who));
        const owesRoll = ruleset
          ? claimsNoRoll || (!vouched && rollable)
          : (!tag.resolvedResult || claimsRulesetDice(tag)) && isEngineRollableSkillCheckTag(tag);
        // A check the character cannot attempt untrained is refused below whatever it carries: no
        // numbers, dice or difficulty the Game Master wrote on it gets it past the sheet.
        if (noRoller || refused || (owesRoll && isResolvableSkillCheckRequest(request, ruleset?.definition))) {
          pending.push({ start: entry.start, end: entry.end, request, tag });
        } else if ((owesRoll || claimsNoRoll || claimsRulesetDice(tag)) && tag.resolvedResult) {
          // This ruleset's own kind of check, carrying numbers the sheet does not vouch for, that
          // cannot be rolled either (an out-of-bounds DC, say). The ask survives; the claimed
          // outcome does not, exactly as a roll that could not happen is saved.
          stripped.push({
            start: entry.start,
            end: entry.end,
            replacement: serializeSparseSkillCheckTag(
              {
                skill: tag.skill,
                dc: tag.dc,
                advantage: tag.advantage,
                disadvantage: tag.disadvantage,
                // The "0dN" of a record that claims no roll labels no dice anybody would throw.
                declaredDice: claimsNoRoll ? undefined : tag.declaredDice,
                ...claimedSystem(tag),
              },
              askExtras(tag),
            ),
          });
          left += 1;
        } else {
          if (tag.resolvedResult) trusted += 1;
          left += 1;
          // Its numbers stand, and what a roll like it does to the sheet is owed all the same.
          if (vouched && (ruleset.definition.resolution.marks || ruleset.definition.resolution.buys)) {
            const rolled = { ...tag.resolvedResult!, ...(tag.who ? { who: tag.who } : {}) };
            const context = loadedContext;
            standing.push({
              start: entry.start,
              end: entry.end,
              text: () => {
                // A check before it may have moved the sheet its numbers were read from. They no longer hold then, and
                // it is rolled as it would be at its place, with the dice a player threw for it.
                const holds = rulesetVouchesFor(ruleset, tag, issued !== null);
                const faces = issued ? [...rolled.rolls] : [];
                const done = resolveSkillCheckWithContext(
                  context,
                  holds ? { ...request, rolled } : request,
                  holds ? undefined : () => faces.shift() ?? rollDieSecurely(20),
                  onSpend,
                );
                // (told as the other outcome before it was rolled again: the story hears so)
                if (!holds) {
                  results.push(done);
                  reread += 1;
                  trusted -= 1;
                  left -= 1;
                  return withCorrection(entry, done, serializeResolvedSkillCheckTag(done));
                }
                return done.bought || done.marked
                  ? serializeResolvedSkillCheckTag(done)
                  : content.slice(entry.start, entry.end);
              },
            });
          }
        }
      }
    }

    if (pending.length === 0) {
      if (stripped.length === 0 && standing.length === 0) return { content, resolved: 0, trusted, left, sparse: 0 };
      const written = rewrite(() => "");
      return {
        content: written,
        ...(results.length ? { results } : {}),
        resolved: reread,
        trusted,
        left,
        sparse: stripped.length,
        ...(notPushable > 0 ? { notPushable } : {}),
        ...(corrected > 0 ? { corrected } : {}),
        ...(spentLive ? { live: spentLive, ended } : {}),
      };
    }

    const context = loadedContext ?? (await options.loadContext());
    keepWho = !!context.ruleset;
    spendContext = context.ruleset ?? null;
    // The pool holds d20s. A ruleset that rolls anything else gets an ordinary Engine roll for its
    // checks, so a pool value is never spent on, or recorded against, a roll it did not decide.
    // That covers both other shapes: a `dice-sum` ruleset whose dice are not one d20, and a
    // `dice-pool` ruleset, which throws a handful of its own die and would otherwise be handed a
    // d20 face to count as one of them.
    // A told attack is asked by the dice of its own roll.
    const poolServes = (by: RulesetDefinition["resolution"] | undefined) =>
      !by || (by.kind === "dice-sum" && by.dice.count === 1 && by.dice.sides === 20);
    let poolTagIndex = 0;
    // Pool checks the allotment could not serve. Saved sparse, so they are counted with the
    // sparse tags rather than the resolved ones: a caller reading `resolved` as "rolled"
    // would otherwise count a check that has no number yet.
    let overflowed = 0;
    // Pool checks that named only a ladder step nobody here has. Saved sparse, like an overflow.
    let unread = 0;
    // Checks the character may not attempt untrained. Saved as the ask with the reason on it, which
    // settles them: nothing later rolls a check the Engine said could not be made.
    let untrained = 0;
    // Checks that pick out no one party member to roll them, by the `who=` each wrote.
    const unknownRoller: string[] = [];
    // Of the pending entries, pushes settled as not pushed while rolling (the rest were settled above).
    let pushRefused = 0;
    // The earlier records this reply's pushes have already thrown again (1.826).
    const pushesUsed = options.pushesUsed ?? new Set<number>();
    const rolled = rewrite((entry) => {
      // A pool check bound before the ruleset was loaded may have named its difficulty by a ladder
      // step; it is read now, with the ruleset in hand, so the pool serves it like any other check.
      let request =
        entry.poolBody != null ? readRulesetDifficulty(entry.request, context.ruleset?.definition) : entry.request;
      // And names its roller now, as the other checks did above, when it names nobody.
      if (entry.poolBody != null && context.ruleset && !request.who) {
        const inferred = inferRulesetCheckWho(context.ruleset, content, entry);
        if (inferred) {
          request = { ...request, who: inferred };
          entry.tag = { ...entry.tag, who: inferred };
        }
      }
      // A push (1.826) is only ever the earlier roll thrown again. Where the ruleset lets a roll be
      // pushed, or the push names no difficulty to roll a fresh check against, one that finds no roll
      // to push is settled as not pushed: rolled afresh it would beat a push, and it would make a
      // second push of the same roll a free new roll. A whole-party push finds none: no one record is
      // the party's.
      // A push a `[branch:]` arm already settled as not pushed stays settled (2).
      const pushOf =
        context.ruleset && entry.tag.push && entry.tag.reason !== "not-pushable"
          ? rulesetPushableRoll(
              context.ruleset.definition,
              { ...entry.tag, who: request.who },
              options.lastReply?.(),
              rulesetRollerOf(context.ruleset),
              pushesUsed,
            )
          : undefined;
      if (
        entry.tag.push &&
        !pushOf &&
        (request.dc === undefined || rulesetTakesPush(context.ruleset?.definition, entry.tag))
      ) {
        notPushable += 1;
        pushRefused += 1;
        return notPushableAsk({ ...entry.tag, dc: entry.request.dc });
      }
      const groupRollers = context.ruleset ? rulesetGroupCheckRollers(context.ruleset, request.who) : undefined;
      if (groupRollers && request.dc !== undefined) {
        const group = resolveRulesetGroupCheck(context, request, groupRollers, options.rollD20, onSpend);
        results.push(...group.results);
        const { who: _party, ...extras } = askExtras(entry.tag) ?? {};
        return serializeRulesetGroupCheck(request, group, extras);
      }
      // Refuse only the ambiguous check before it takes a die. The other players still roll.
      const refusedRoller = context.ruleset
        ? !groupRollers && rulesetCheckRollerRefused(context.ruleset, request.who)
        : context.roomCharacters &&
          request.who &&
          uniqueCardKeyFor(context.roomCharacters.keys(), request.who) === null;
      if (refusedRoller) {
        unknownRoller.push(request.who?.trim() ?? "");
        return serializeSparseSkillCheckTag(
          {
            skill: request.skill,
            dc: entry.request.dc,
            advantage: request.advantage,
            disadvantage: request.disadvantage,
            declaredDice: entry.tag.declaredDice,
            ...claimedSystem(entry.tag),
          },
          { ...(askExtras(entry.tag) ?? {}), reason: "unknown-roller" },
        );
      }
      if (context.ruleset && rulesetRefusesUntrained(context.ruleset, request)) {
        untrained += 1;
        return serializeSparseSkillCheckTag(
          {
            skill: request.skill,
            dc: entry.request.dc,
            advantage: request.advantage,
            disadvantage: request.disadvantage,
            declaredDice: entry.tag.declaredDice,
            ...claimedSystem(entry.tag),
          },
          { ...(askExtras(entry.tag) ?? {}), reason: "untrained" },
        );
      }
      if (request.dc === undefined) {
        unread += 1;
        return serializeSparseSkillCheckTag(
          {
            skill: request.skill,
            advantage: request.advantage,
            disadvantage: request.disadvantage,
            declaredDice: entry.tag.declaredDice,
            ...claimedSystem(entry.tag),
          },
          askExtras(entry.tag),
        );
      }
      const rulesetResolution = context.ruleset && rolledBy(context.ruleset, request).resolution;
      if (entry.poolBody != null && options.pool && poolServes(rulesetResolution)) {
        // A ruleset that has no advantage rolls one die whatever the tag asked for, so only one
        // pool value may be reserved and recorded for it.
        const poolRequest =
          rulesetResolution && rulesetResolution.kind === "dice-sum" && !rulesetResolution.advantage
            ? { ...request, advantage: false, disadvantage: false }
            : request;
        const spent = resolvePoolCheckTag(
          options.pool,
          context,
          poolRequest,
          entry.tag,
          entry.poolBody,
          poolTagIndex,
          onSpend,
        );
        poolTagIndex += 1;
        if (spent) {
          results.push(spent.result);
          return withCorrection(entry, spent.result, spent.record);
        }
        // Overflow: no value exists, so nothing is written. The ask is kept, every number
        // is dropped, and the outcome is owed to the next turn — never a second request.
        overflowed += 1;
        return serializeSparseSkillCheckTag(
          {
            skill: request.skill,
            dc: entry.request.dc,
            advantage: request.advantage,
            disadvantage: request.disadvantage,
            declaredDice: entry.tag.declaredDice,
            ...claimedSystem(entry.tag),
          },
          askExtras(entry.tag),
        );
      }
      // A push repeats the earlier roll: nothing is spent, used, applied or added to it.
      const result = resolveSkillCheckWithContext(
        context,
        pushOf
          ? {
              ...request,
              pushOf,
              spend: undefined,
              useEntry: undefined,
              apply: undefined,
              bonusDice: undefined,
              reroll: undefined,
              gear: undefined,
            }
          : request,
        options.rollD20,
        onSpend,
        { issuedD20s: issued, roomD20s: options.roomD20s },
      );
      // C: the roller declines a push its own check cannot make (an override with no push, an earlier
      // roll this pool could not have made). That roll was a fresh one, so it is not kept.
      if (pushOf && result.pushed === undefined && !result.bought && !result.automatic) {
        notPushable += 1;
        pushRefused += 1;
        return notPushableAsk({ ...entry.tag, dc: entry.request.dc });
      }
      if (pushOf?.at !== undefined && (result.pushed !== undefined || result.bought)) pushesUsed.add(pushOf.at);
      results.push(result);
      // The result carries what the roll applied (who, the other ability, the dice added), so a
      // saved turn says exactly that. None of it is set outside a ruleset game, byte for byte.
      return withCorrection(entry, result, serializeResolvedSkillCheckTag(result));
    });
    if (corrected > 0) {
      logger.info(
        "[game/skill-check] %d re-rolled check(s) came out unlike the outcome the model wrote for chat %s; a correction line follows each",
        corrected,
        options.chatId ?? "unknown",
      );
    }
    if (notPushable > 0) {
      logger.debug(
        "[game/skill-check] %d push(es) found no roll in the previous reply to push for chat %s",
        notPushable,
        options.chatId ?? "unknown",
      );
    }
    const refusedRoller = unknownRoller.length;
    if (refusedRoller > 0) {
      logger.info(
        "[game/skill-check] %d check(s) pick out no one party member to roll them for chat %s (%s); not rolled",
        refusedRoller,
        options.chatId ?? "unknown",
        unknownRoller.map((who) => who || "nobody").join(", "),
      );
    }
    return {
      content: rolled + shotTags(context.ruleset, [...(options.branchResults ?? []), ...results], rolled),
      results,
      resolved: reread + pending.length - overflowed - unread - untrained - refusedRoller - pushRefused,
      trusted,
      left: left + overflowed + unread + untrained + refusedRoller + pushRefused,
      sparse: overflowed + unread + untrained + refusedRoller + pushRefused + stripped.length,
      ...(untrained > 0 ? { untrained } : {}),
      ...(notPushable > 0 ? { notPushable } : {}),
      ...(refusedRoller > 0 ? { unknownRoller: { count: refusedRoller, written: unknownRoller } } : {}),
      ...(corrected > 0 ? { corrected } : {}),
      ...(spentLive ? { live: spentLive, ended } : {}),
    };
  } catch (err) {
    // The log itself must not be a second way to fail: a rejected value with a
    // throwing getter would otherwise escape this catch and take the turn down.
    try {
      logger.error(
        err,
        "[game/skill-check] Could not roll %d check tag(s) for chat %s; saving them sparse rather than as written",
        pending.length,
        options.chatId ?? "unknown",
      );
    } catch {
      logger.error(
        "[game/skill-check] Could not roll %d check tag(s); the failure also refused to serialize",
        pending.length,
      );
    }
    standing.length = 0;
    // Nothing was found to owe a roll before this failed, so there is nothing to strip and the text
    // stands as the model wrote it.
    if (pending.length === 0) {
      if (stripped.length === 0) return { content, resolved: 0, trusted, left, sparse: 0 };
      return {
        content: rewrite(() => ""),
        resolved: 0,
        trusted,
        left,
        sparse: stripped.length,
        ...(notPushable > 0 ? { notPushable } : {}),
      };
    }
    // Otherwise: pure string work over tags already parsed above, so the honest
    // path cannot fail its way back into saving the model's numbers.
    const honest = rewrite((entry) =>
      serializeSparseSkillCheckTag(
        {
          skill: entry.request.skill,
          dc: entry.request.dc,
          advantage: entry.request.advantage,
          disadvantage: entry.request.disadvantage,
          preRolledD20: entry.request.preRolledD20,
          declaredDice: entry.tag.declaredDice,
          ...claimedSystem(entry.tag),
        },
        askExtras(entry.tag),
      ),
    );
    return {
      content: honest,
      resolved: 0,
      trusted,
      left: left + pending.length,
      sparse: pending.length + stripped.length,
      ...(notPushable > 0 ? { notPushable } : {}),
    };
  }
}

/** The attributes a check tag keeps when its numbers are dropped: the ask, never the answer. */
const POOL_CLAIM_KEPT_ATTRIBUTES = new Set([
  "skill",
  "dc",
  "difficulty",
  "mode",
  "dice",
  "resolution",
  "threshold",
  "explode",
  "double",
  "reroll",
]);

/**
 * Write an unrollable pool check back without the numbers the model claimed for it. The attributes
 * that describe the ask are kept exactly as written; `rolls=`, `used=`, `modifier=`, `total=`,
 * `result=` and `pool=` are dropped, so the next turn reads an ask with no answer.
 */
export function stripPoolClaims(body: string): string {
  const kept = readGmTagAttributes(body)
    .filter((attribute) => POOL_CLAIM_KEPT_ATTRIBUTES.has(attribute.key.toLowerCase()))
    .map((attribute) => `${attribute.key}=${attribute.rawValue}`);
  return `[skill_check: ${kept.join(" ")}]`;
}

/**
 * A pool check's request, with the DC bounded rather than the tag refused.
 *
 * The model chooses the DC after seeing the die, and `isResolvableSkillCheckRequest` never sees a
 * tag the reader trusted, so the numeric bound is applied here. It is a clamp rather than a
 * refusal, which would leave the ask unrolled over a number the model wrote.
 *
 * Returns null only for a skill this path would never roll at all.
 */
export function boundPoolCheckRequest(tag: SkillCheckTag): SkillCheckRequest | null {
  if (!tag.skill || tag.skill.length > SKILL_CHECK_MAX_SKILL_LENGTH) return null;
  // A difficulty named only by its ladder step has no number yet. It is read off the ladder when the
  // pool is spent, which is after the ruleset is loaded; a tag with neither has nothing to roll against.
  if (tag.dc === undefined && !tag.difficulty) return null;
  // ponytail: the pool clamps to the Engine's own DC bounds even in a ruleset game whose ladder
  // reaches further, because the pool is bound before the ruleset is loaded. Widen it if a ruleset
  // with a wider ladder is ever played with the sighted pool on.
  const dc =
    tag.dc === undefined ? undefined : Math.min(SKILL_CHECK_MAX_DC, Math.max(SKILL_CHECK_MIN_DC, Math.round(tag.dc)));
  return {
    skill: tag.skill,
    ...(dc !== undefined ? { dc } : {}),
    advantage: tag.advantage,
    disadvantage: tag.disadvantage,
    // Read only by a ruleset game; the Engine's own rules ignore them and write the same bytes.
    // The three per-check freedoms ride along so the roll applies exactly what the record will
    // say it applied, whether the pool serves the check or the Engine rolls it blind.
    who: tag.who,
    withAbility: tag.withAbility,
    ...(tag.purpose ? { purpose: tag.purpose } : {}),
    ...(tag.buy ? { buy: tag.buy } : {}),
    ...(tag.stakes ? { stakes: tag.stakes } : {}),
    threshold: tag.threshold,
    bonusDice: tag.bonusDice,
    ...(tag.darkDice != null ? { darkDice: tag.darkDice } : {}),
    ...(tag.upgrades != null ? { upgrades: tag.upgrades } : {}),
    ...(tag.setback != null ? { setback: tag.setback } : {}),
    ...(tag.upgradeOwn != null ? { upgradeOwn: tag.upgradeOwn } : {}),
    ...diceAsk(tag),
    // The step a difficulty was named by still sets a pool's target, and the faces a check moved
    // are the same ask, so whichever path rolls it rolls what the tag asked for.
    ...(tag.difficulty ? { difficulty: tag.difficulty } : {}),
    ...(tag.explode != null ? { explode: tag.explode } : {}),
    ...(tag.double != null ? { double: tag.double } : {}),
    ...(tag.reroll ? { reroll: tag.reroll } : {}),
    // Deliberately no `preRolledD20`: under the pool a number in `rolls=` is the model's
    // claim about a slot, not a die the player threw, and adopting it would be obeying
    // the one field the authority rule says is never obeyed.
  };
}

/**
 * Spend the pool for one d20 check and re-derive every number in its record.
 *
 * It spends the next unconsumed d20 value in reading order (two under advantage or disadvantage, as
 * the shipped roller throws), applies the sheet modifier through the same resolver every other
 * check uses, and re-serializes. What the model wrote in `pool=` and `rolls=` is compared against
 * what was spent and recorded as a mismatch, and never obeyed.
 *
 * Null means the allotment is exhausted: the caller writes the tag back sparse and nothing is
 * invented.
 */
export function resolvePoolCheckTag(
  pool: GameDicePoolSession,
  context: SkillCheckModifierContext,
  request: SkillCheckRequest,
  tag: SkillCheckTag,
  /** The tag body as written, so the audit can read the model's own `rolls=`. */
  body: string,
  tagIndex: number,
  onSpend?: SheetSpend,
): { result: SkillCheckResult; record: string } | null {
  // Two under advantage or disadvantage. Where a ruleset rolls twice, that is counted once the
  // character's conditions and items are counted with the Game Master's `mode=`: a lean they cancel
  // throws one, and one they add throws two.
  const asked = request.advantage !== request.disadvantage && (request.advantage || request.disadvantage);
  const ruleset = context.ruleset && rulesetStoryAttack(context.ruleset, request).ruleset;
  const resolution = ruleset?.definition.resolution;
  const leans = resolution?.kind === "dice-sum" && resolution.advantage;
  const needed = (leans ? rulesetCheckThrowsTwice(ruleset!, request) : asked) ? 2 : 1;
  const spent = pool.spend("d20", needed, tagIndex);
  if (!spent) {
    pool.recordOverflow("no d20 value left", `${tag.skill} dc=${request.dc}`);
    return null;
  }

  const queue = spent.map((entry) => entry.value);
  let cursor = 0;
  const result = resolveSkillCheckWithContext(
    context,
    request,
    () => queue[cursor++] ?? queue[queue.length - 1]!,
    onSpend,
  );
  const fromPool = !thrownAgain.has(result.rolls);
  pool.audit(spent, {
    // The raw name is carried even when it did not parse, because "written and
    // unreadable" is the same disagreement as "written and wrong".
    ...(tag.poolRaw !== undefined ? { rawPool: tag.poolRaw } : {}),
    ...(tag.poolSlots ? { slots: tag.poolSlots.slots } : {}),
    // The model's OWN `rolls=`, read straight from the body: the result's rolls are the
    // engine's, so comparing those against themselves would never find an invented number.
    values: readClaimedRolls(body),
  });
  logPoolDcFit(pool, result.dc, result.usedRoll, result.modifier);
  return {
    result,
    record: serializeResolvedSkillCheckTag(
      result,
      fromPool
        ? {
            pool: formatPoolSlotName(
              "d20",
              spent.map((entry) => entry.slot),
            ),
          }
        : undefined,
    ),
  };
}

/** The numbers the model wrote in `rolls=`, for the pool audit. Never used as a roll. */
function readClaimedRolls(body: string): number[] {
  const raw = readGmTagAttributes(body).find((attribute) => attribute.key.toLowerCase() === "rolls")?.rawValue;
  if (!raw) return [];
  return raw
    .trim()
    .replace(/^["']|["']$/g, "")
    .split(/[|,]/)
    .map((entry) => Number.parseInt(entry.trim(), 10))
    .filter((entry) => Number.isFinite(entry));
}

/**
 * Rewrite the first check tag in a saved message that still owes a real roll.
 *
 * "Owes a roll" is the shared reader's verdict, not a `result=` grep: `parseSkillCheckTagBody`
 * returns `resolvedResult` only for numbers that survive the client's own audit, so a complete tag
 * with broken arithmetic is overwritten too.
 *
 * A tag the shared reader cannot read is left alone, and so is one naming a system the engine does
 * not implement: this endpoint only ever rolls one d20, and would put its own rules in place of the
 * GM's in the saved message.
 */
export function replaceFirstUnresolvedSkillCheckTag(
  content: string,
  request: { skill: string; dc?: number; difficulty?: string },
  result: SkillCheckResult,
): string {
  const sameDifficulty = (tag: { dc?: number; difficulty?: string }) =>
    request.dc !== undefined
      ? tag.dc === request.dc
      : tag.dc === undefined &&
        (tag.difficulty ?? "").trim().toLowerCase() === (request.difficulty ?? "").trim().toLowerCase();
  let replaced = false;
  return content.replace(createSkillCheckTagRegex(), (fullTag, body: string) => {
    if (replaced) return fullTag;

    const tag = parseSkillCheckTagBody(body);
    if (!tag || tag.resolvedResult) return fullTag;
    if (!isEngineRollableSkillCheckTag(tag)) return fullTag;
    // Settled: the character could not attempt it, and a later roll of the same skill is a new check.
    if (tag.reason) return fullTag;
    if (tag.skill.trim().toLowerCase() !== request.skill.trim().toLowerCase()) return fullTag;
    // The same ask: the same number, or, for a check that named only its ladder step, the same step.
    if (!sameDifficulty(tag)) return fullTag;
    // Set by a ruleset game only: the tag must then be that character's own.
    if (result.who && (tag.who ?? "").trim().toLowerCase() !== result.who.trim().toLowerCase()) return fullTag;

    replaced = true;
    // The result holds what the roll applied of `with=` and `bonus=`, so the record needs nothing
    // from the tag.
    return serializeResolvedSkillCheckTag(result);
  });
}
