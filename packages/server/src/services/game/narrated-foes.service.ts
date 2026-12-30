// What the foes of a fight told in the story are likely to do next: the list the Game Master of a Tactical boss fight
// gets, for a fight with no battle screen. The fight as told is set up on the side, with the
// party as their sheets stand and the foes the Game Master named, and the Engine's own tactics say what each would do.
// Nothing of it is kept: the Game Master tells the fight, with the dice of each foe's next move thrown beforehand.
import {
  applyRulesetCombatChoice,
  applyRulesetSheetOp,
  RULESET_PASS_OPTION,
  marinaraRandom,
  parseRulesetCombatDice,
  readRulesetLive,
  rulesetAverageAmount,
  normalizeGameDifficulty,
  rulesetCatalogIdsForBuild,
  rulesetFightTold,
  readToldFoes,
  toldFoeCreature,
  toldFoeLeft,
  toldFoeOne,
  toldFoeStandIns,
  TOLD_FOES_MAX,
  rulesetBudgetLevel,
  rulesetCombatDamageKind,
  rulesetCombatHealth,
  rulesetCombatOptions,
  rulesetEncounterBudget,
  rulesetFightWorth,
  type GameFightLine,
  type RulesetCombatant,
  type GameInventoryStack,
  type RulesetCatalogEntriesById,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetLiveStates,
  type RulesetSheetBuild,
  type RulesetSheetItem,
  type ToldFoe,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import {
  rulesetAttackDice,
  rulesetSheetAttacks,
  type ToldFightAttacks,
  toldHitsThrown,
  weaponsDrawn,
} from "./ruleset-attack-check.service.js";
import { createCombatDirector } from "./combat-director.service.js";
import { loadBestiary, loadFightCatalogs } from "./combat-director-catalogs.js";
import {
  heldRead,
  saveWaits,
  type ToldShaken,
  toldMemory,
  throwToldRound,
  toldFoeKind,
  toldFoesHeld,
  type ToldRound,
  toldRoundText,
} from "./narrated-round.service.js";
import { loadRulesetRegistry, resolveGameRuleset } from "./ruleset-registry.service.js";
import { loadGameRulesetSheetContext } from "./ruleset-sheet-turn.service.js";
import { createRulesetFight, rankRulesetChoices, rulesetSuggestionReason } from "./ruleset-combat-director.service.js";

/** How many kinds of foe are listed, and how many things each may do. */
const KINDS = 5;
const MOVES = 3;
/** How many of a kind have their dice thrown one by one. */
const THROWN = 4;

export interface NarratedFight {
  foes: Array<ToldFoe & { left: number; kind?: string; full?: number; from?: string }>;
  /** Pages of it told so far. */
  round: number;
  /** The last page. */
  page: string;
  /** Who was in it and no longer is: "eye-wolf", "2 raiders". */
  out: string[];
}

/** The full health a foe's bracket gives it: 11 of "crossbowman (7 of 11 health left)". */
const saidFull = (name: string) => Number(/\([^)]*\d+\s*(?:of|\/)\s*(\d+)[^)]*\)/u.exec(name)?.[1] ?? 0);

/** A bracket that leaves the sum to the reader: "(less your blow)", "(minus the arrow)". */
const UNSAID = /\([^)]*\b(?:less|minus|after|unless|depending|if)\b[^)]*\)/iu;

/** What a foe's bracket calls it, beside how it fares: "bandit captain" of "Garrick Thorne (bandit captain, 7 of 11)". */
const saidKind = (name: string) =>
  (/\(([^)]*)\)/u.exec(name)?.[1] ?? "")
    .split(/[,;]/u)
    .map((part) => part.trim())
    .find((part) => /\p{L}/u.test(part) && !/\d|hurt|wound|bleed|injur|health|dying|barely|left\b/iu.test(part));

const bare = (name: string) => name.replace(/\s*\([^)]*\)/gu, "").trim() || name;

/** What only says how a foe fares or which of several it is: "the wounded crossbowman" is the crossbowman. */
const PASSING_WORDS =
  /^(?:the|an?|last|other|remaining|surviving|first|second|third|wounded|injured|hurt|bleeding|dying|limping|staggering|staggered|battered)$/u;
const plainKey = (key: string) =>
  key
    .split(" ")
    .filter((word) => !PASSING_WORDS.test(word))
    .join(" ") || key;

/** How many of each kind are told of. The last word says which kind: "the rotted knight" is "the knight" a page later. */
function toldKinds(foes: readonly ToldFoe[]): Map<string, { name: string; count: number }> {
  const kinds = new Map<string, { name: string; count: number }>();
  for (const foe of foes) {
    const name = (foe.count ?? 1) > 1 ? toldFoeOne(bare(foe.name)) : bare(foe.name);
    const kind = lastWord(toldFoeOne(name).toLowerCase());
    const known = kinds.get(kind);
    kinds.set(kind, { name: known?.name ?? name, count: (known?.count ?? 0) + Math.max(1, foe.count ?? 1) });
  }
  return kinds;
}

/** The fight the story is in now, from the replies so far. Null outside one, or in one whose foes nobody named. */
export function narratedFightNow(replies: readonly string[]): NarratedFight | null {
  let foes: ToldFoe[] = [];
  let round = 0;
  let page = "";
  const out = new Map<string, { name: string; count: number }>();
  // How much was left of each at the last reply that said so.
  const stood = new Map<string, number>();
  // What the story first called each of them, for the replies that name them alone.
  const called = new Map<string, string>();
  // Each one's full health as first told, whatever is said of how it fares: a crossbowman with 11 had 32 a page later.
  const full = new Map<string, number>();
  for (const reply of replies) {
    const state = [...reply.matchAll(/\[state:\s*(\w+)\]/giu)].at(-1)?.[1]?.toLowerCase();
    if (state && state !== "combat") round = 0;
    else if (state || round) round++;
    if (!round) {
      foes = [];
      out.clear();
      called.clear();
      full.clear();
      stood.clear();
      continue;
    }
    if (/\[foes:/iu.test(reply)) {
      const now = readToldFoes(reply);
      const left = toldKinds(now);
      for (const [kind, { name, count }] of toldKinds(foes)) {
        const gone = count - (left.get(kind)?.count ?? 0);
        if (gone > 0) out.set(kind, { name, count: (out.get(kind)?.count ?? 0) + gone });
      }
      foes = now;
      for (const { name } of now) {
        const key = nameKey(bare(name));
        const kind = saidKind(name);
        if (kind && !called.has(key)) called.set(key, kind);
        const plain = plainKey(key);
        // (two of a name on one page are two foes, each with its own)
        const alone = now.filter((one) => plainKey(nameKey(bare(one.name))) === plain).length === 1;
        const said = (alone && full.get(plain)) || saidFull(name);
        if (said && !full.has(key)) full.set(key, said);
        if (said && !full.has(plain)) full.set(plain, said);
        // ("Rusk (7 of 11, less your blow)" says a number; "Rusk (less your blow)" says none)
        if (!UNSAID.test(name) || /\d/u.test(name)) {
          stood.set(key, toldFoeLeft(name));
          stood.set(plain, toldFoeLeft(name));
        }
      }
    }
    page = reply;
  }
  if (!round || !foes.length) return null;
  const left = (name: string) => {
    const key = nameKey(bare(name));
    return UNSAID.test(name) && !/\d/u.test(name)
      ? (stood.get(key) ?? stood.get(plainKey(key)) ?? 1)
      : toldFoeLeft(name);
  };
  return {
    foes: foes.map((foe) => {
      const kind = called.get(nameKey(bare(foe.name)));
      const key = nameKey(bare(foe.name));
      const most = full.get(key);
      return {
        ...foe,
        name: bare(foe.name),
        left: left(foe.name),
        ...(kind ? { kind } : {}),
        ...(most ? { full: most } : {}),
      };
    }),
    round,
    page,
    out: [...out.values()].map(({ name, count }) => (count > 1 ? `${count} of the kind "${name}"` : name)),
  };
}

/** How many replies after a fight still hear who was in it. */
const AFTER = 4;

/**
 * Who was in the fight that has just ended. A bandit captain spoke of a fourth dead man where three had fought. Empty with no fight in the last few replies, or with one still going.
 */
export function narratedFoughtText(replies: readonly string[]): string {
  const states = replies.map((reply) => [...reply.matchAll(/\[state:\s*(\w+)\]/giu)].at(-1)?.[1]?.toLowerCase());
  const last = states.lastIndexOf("combat");
  const ended = states.findIndex((state, at) => at > last && !!state);
  if (last < 0 || ended < 0 || replies.length - ended > AFTER) return "";
  const fight = narratedFightNow(replies.slice(0, ended));
  if (!fight) return "";
  const still = fight.foes.map(({ name, count }) => ((count ?? 1) > 1 ? `${count} ${name}` : name));
  return [
    "THE FIGHT THAT HAS JUST ENDED. These were all the foes in it, and there were no others:",
    ...(fight.out.length ? [`- Out of it before its last reply: ${fight.out.join("; ")}.`] : []),
    `- In it to the end: ${still.join("; ")}.`,
    "When somebody speaks of the dead, the fled or the captured, count only these, as the story told each of them.",
  ].join("\n");
}

/**
 * Who is out of the fight stays out. Two wolves told as dead were in the next reply's list again, and a knight who
 * "fell apart" fought on: that system gives its monsters no health to count.
 */
export function narratedOutText(fight: Pick<NarratedFight, "out">): string {
  return [
    ...(fight.out.length ? [`ALREADY OUT OF THIS FIGHT: ${fight.out.join("; ")}. None of them comes back.`] : []),
    "If your last reply told that a foe died, fell apart, fled or gave up, that foe is out of the fight now, even if its [foes: ...] still names it. It never acts again, and [foes: ...] leaves it out from now on. When nobody is left, the fight is over: write the state the story is in then.",
  ].join("\n");
}

/** A creature of the ruleset's own bestiary, as a told foe is matched to it. */
export interface ToldCreature {
  /** `"<catalogId>/<entryId>"`. */
  ref: string;
  label: string;
  tier: string;
  /** One of the ruleset's bosses: legendary resistance, a lair or signature actions. */
  boss?: true;
  /** What it is, in the ruleset's own word: "Beast". */
  type?: string;
}

/** The creatures of a bestiary a told foe may be: those on the ruleset's own scale. */
export function toldCreatures(definition: RulesetDefinition, bestiary: RulesetCatalogEntriesById): ToldCreature[] {
  const tiers = new Set(definition.combat?.threat?.tiers.map((tier) => tier.id));
  return Object.entries(bestiary).flatMap(([catalogId, entries]) =>
    entries.flatMap(({ id, label, creature }) =>
      creature && tiers.has(creature.tier)
        ? [
            {
              ref: `${catalogId}/${id}`,
              label,
              tier: creature.tier,
              ...(creature.type ? { type: creature.type } : {}),
              ...(creature.legendaryResistance || creature.lairInitiative !== undefined || creature.signaturePoints
                ? { boss: true as const }
                : {}),
            },
          ]
        : [],
    ),
  );
}

export interface NarratedParty {
  definition: RulesetDefinition;
  cards: ReadonlyArray<{ name: string; build: RulesetSheetBuild; items?: readonly RulesetSheetItem[] }>;
  /** The party's cards as the game keeps them, for the sheets of a fight on numbers. */
  rawCards: unknown;
  playerName: string | null;
  live: RulesetLiveStates | null;
  partyCatalogs: RulesetCatalogEntriesById;
  bestiary: RulesetCatalogEntriesById;
  creatures: readonly ToldCreature[];
  difficulty: string;
}

interface Likely {
  name: string;
  count?: number;
  creature: string;
  health?: { value: number; max: number };
  /** What an attack on them must reach, where the ruleset has such a number. */
  defense?: number;
  moves: string[];
  /** The hits among those moves' dice, for the player to see what was rolled. */
  rolls?: FoeRoll[];
}

/** A foe's attack that hit, as its dice were thrown for the prompt. */
export interface FoeRoll {
  move: string;
  target: string;
  dealt: number;
  /** "19 against 16". */
  roll: string;
}

/** The creature a foe is told of as: the one its name means, else for a person one of the ordinary people a party like this may meet, always the same. */
function meant(party: NarratedParty, foe: ToldFoe & { kind?: string }): ToldCreature | undefined {
  // A name says less than what it stands for: a captain by name alone was fought as a cultist.
  const like =
    toldFoeCreature(foe.name, party.creatures) ?? (foe.kind ? toldFoeCreature(foe.kind, party.creatures) : undefined);
  if (like) return like;
  const living = toldFoeStandIns(
    foe.name,
    party.creatures.filter((one) => !one.boss),
  );
  // Nobody the bestiary knows: an ordinary one of the weakest rank that has any, and always the same one.
  // ("the crossbowman on the ridge" is the crossbowman of the page before)
  const rank = party.definition.combat!.threat!.tiers.find((tier) => living.some((one) => one.tier === tier.id));
  const weakest = living.filter((one) => one.tier === rank?.id);
  const random = marinaraRandom(`told:${lastWord(toldFoeOne(nameKey(foe.name)))}`);
  return weakest[Math.floor(random() * weakest.length)];
}

/** One throw for each of a kind, up to a few. */
const copiesOf = (foe: ToldFoe) =>
  Array.from({ length: Math.min(THROWN, Math.max(1, foe.count ?? 1)) }, (_, copy) => copy);

const thrownText = (thrown: readonly string[]) =>
  thrown.length
    ? ` [dice thrown: ${thrown.map((each, copy) => (thrown.length > 1 ? `#${copy + 1} ${each}` : each)).join(" / ")}]`
    : "";

/** The hit among the events of one foe's move, where it was one attack at one person with dice added up. */
function foeRoll(
  definition: RulesetDefinition,
  move: string,
  events: ReturnType<typeof choiceThrown>,
  nameOf: (id: string) => string,
): FoeRoll[] {
  if (rulesetAttackDice(definition) !== "over") return [];
  const attacks = events.flatMap((event) => (event.type === "attack" ? [event] : []));
  const [attack] = attacks;
  if (!attack || attacks.length > 1 || attack.outcome === "miss") return [];
  const dealt = events.reduce(
    (sum, event) => sum + (event.type === "damage" && event.targetId === attack.targetId ? event.dealt : 0),
    0,
  );
  return dealt > 0
    ? [{ move, target: nameOf(attack.targetId), dealt, roll: `${attack.total} against ${attack.defense}` }]
    : [];
}

/**
 * Writes what a foe rolled beside each wound of the reply that is one of the hits thrown for it. A wound with no roll in
 * sight looked made up: "Mirelle 27 to 18", and no attack anywhere.
 */
export function tellFoeRolls(content: string, rolls: readonly FoeRoll[]): string {
  if (!rolls.length) return content;
  const attribute = (tag: string, name: string) =>
    new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "iu").exec(tag)?.[1]?.trim().toLowerCase() ?? "";
  return content.replace(/\[sheet:[^\]]*\]/giu, (tag) => {
    if (attribute(tag, "op") !== "damage" || attribute(tag, "now")) return tag;
    const [who, from, amount] = [attribute(tag, "who"), attribute(tag, "from"), Number(attribute(tag, "amount"))];
    const hit = rolls.find(
      (one) => one.dealt === amount && nameKey(one.target) === who && from.includes(one.move.toLowerCase()),
    );
    return hit ? tag.replace(/(\bfrom\s*=\s*"[^"]*)"/iu, (_, said: string) => `${said} (${hit.roll})"`) : tag;
  });
}

const nameKey = (name: string) => name.trim().toLowerCase();
// ("Orc 2" is an orc)
const lastWord = (name: string) => toldFoeKind(name).split(/\s+/u).at(-1)!;

/** A foe's health as the fight counts it, with the full health the story gave it first. */
const healthTold = (foe: NarratedFight["foes"][number], value: number, max: number) =>
  foe.full
    ? { value: Math.max(1, Math.round(foe.full * foe.left)), max: foe.full }
    : { value: Math.max(1, value), max };

/** The foes a told fight names, each as the creature it means. */
const meantFoes = (fight: NarratedFight, party: NarratedParty, most = KINDS) =>
  fight.foes.slice(0, most).flatMap((foe, at) => {
    const creature = meant(party, foe);
    return creature ? [{ foe, creature, id: `foe${at + 1}` }] : [];
  });

/** A told foe with what it fights as: a creature, or only its place on the ruleset's scale of threats. */
interface ToldFighter {
  id: string;
  foe: NarratedFight["foes"][number];
  creature: { label?: string; tier?: string };
}

/** The hardest place on the scale of threats where this many together are still a fight for this party. */
function fittingTier(party: NarratedParty, count: number): string | undefined {
  const { definition } = party;
  const { tiers = [], budget } = definition.combat?.threat ?? {};
  const may = budget
    ? rulesetEncounterBudget(
        definition,
        party.cards.map((card) => rulesetBudgetLevel(budget, card.build.fields)),
        normalizeGameDifficulty(party.difficulty),
      )
    : null;
  const fits = tiers.filter(
    (tier) => rulesetFightWorth(definition, Array(count).fill(tier.id), party.cards.length) <= (may?.worth ?? 0),
  );
  return (fits.at(-1) ?? tiers[0])?.id;
}

const partyMembers = (party: Pick<NarratedParty, "cards">) =>
  party.cards.map((card, at) => ({ id: `party${at + 1}`, name: card.name }));

/** Those creatures with their usual health in place of dice for it: a told fight is set up anew each reply, and a bandit
 *  had 4 health in one, 13 in the next. */
function withSteadyHealth(bestiary: RulesetCatalogEntriesById, labels: ReadonlySet<string>): RulesetCatalogEntriesById {
  return Object.fromEntries(
    Object.entries(bestiary).map(([id, entries]) => [
      id,
      entries.map((entry) => {
        const health = labels.has(entry.label) ? entry.creature?.health : undefined;
        const dice = health && typeof health === "object" && health.dice ? parseRulesetCombatDice(health.dice) : null;
        if (!dice || typeof health !== "object") return entry;
        const usual = Math.max(1, Math.floor(rulesetAverageAmount(dice)) + (health.flat ?? 0));
        return { ...entry, creature: { ...entry.creature!, health: usual } };
      }),
    ]),
  );
}

/** The told fight set up on numbers, with everybody as they stand. */
function toldFight(
  definition: RulesetDefinition,
  fight: NarratedFight,
  party: NarratedParty,
  foes: ReadonlyArray<ToldFighter>,
) {
  const built = createRulesetFight({
    definition,
    seed: fight.round,
    // The story says who stands where: no squares to walk before a blow.
    positioned: false,
    party: partyMembers(party),
    enemies: foes.map(({ foe, creature, id }) => ({
      id,
      name: foe.name,
      ...(creature.label ? { creature: creature.label } : {}),
      tier: creature.tier,
      ...(foe.left < 1 ? { hurt: foe.left } : {}),
    })),
    cards: party.rawCards,
    playerName: party.playerName,
    live: party.live,
    partyCatalogs: party.partyCatalogs,
    bestiary: withSteadyHealth(party.bestiary, new Set(foes.flatMap(({ creature }) => creature.label ?? []))),
    // (without them a foe's dice were thrown at people with no armor on)
    items: (name) =>
      weaponsDrawn(definition, party.cards.find((card) => nameKey(card.name) === nameKey(name))?.items) ?? [],
  });
  if (!built.ok) {
    logger.debug("[game/narrated] %s", built.error);
    return null;
  }
  built.fight.encounter.round = Math.max(1, fight.round);
  return built.fight;
}

/** That fight as the Engine's tactics read one. */
function toldDirector(
  party: NarratedParty,
  fight: NarratedFight,
  foes: ReadonlyArray<ToldFighter>,
  told: NonNullable<ReturnType<typeof toldFight>>,
) {
  const unit = (one: { id: string; name: string }, side: "player" | "enemy") => ({
    ...one,
    side,
    hp: 1,
    maxHp: 1,
    attack: 0,
    defense: 0,
    speed: 0,
    level: 1,
  });
  const state = createCombatDirector({
    id: "told",
    anchor: "told",
    style: "ruleset",
    party: partyMembers(party).map((one) => unit(one, "player")),
    enemies: foes.map(({ id, foe }) => unit({ id, name: foe.name }, "enemy")),
    gm: false,
    difficulty: party.difficulty,
    seed: fight.round,
  });
  state.rulesetFight = told;
  return state;
}

/** One choice made and answered by nobody: every question the blow asks is let go by. */
function choiceThrown(
  definition: RulesetDefinition,
  encounter: RulesetEncounterState,
  choice: Parameters<typeof applyRulesetCombatChoice>[2],
  roller: (sides: number) => number,
) {
  let { state, events } = applyRulesetCombatChoice(definition, encounter, choice, roller);
  for (let asked = 0; state.window && asked < 12; asked++) {
    const pass = {
      actorId: state.window.waiting[0]!,
      optionId: RULESET_PASS_OPTION,
      targetIds: [],
      window: state.window.id,
    };
    const next = applyRulesetCombatChoice(definition, state, pass, roller);
    state = next.state;
    events = [...events, ...next.events];
  }
  return events;
}

/** Which boxes of a wound track a blow fills: " (aggravated)". Empty where health is a number. */
const damageKind = (definition: RulesetDefinition, type: string | undefined) => {
  const kind = definition.combat && rulesetCombatDamageKind(definition.combat, type);
  return kind ? ` (${kind})` : "";
};

/** What each foe of the fight would do, the likeliest first. */
export function narratedFoesLikely(fight: NarratedFight, party: NarratedParty): Likely[] {
  const foes = meantFoes(fight, party);
  if (!foes.length || !party.cards.length) return [];
  const listed = (
    of: (typeof foes)[number],
    moves: string[],
    defense?: number,
    health?: Likely["health"],
    more?: Pick<Likely, "rolls">,
  ): Likely[] =>
    moves.length
      ? [
          {
            name: (of.foe.count ?? 1) > 1 ? toldFoeOne(of.foe.name) : of.foe.name,
            ...(of.foe.count ? { count: of.foe.count } : {}),
            creature: of.creature.label,
            ...(defense !== undefined ? { defense } : {}),
            ...(health ? { health } : {}),
            ...more,
            moves,
          },
        ]
      : [];
  const diceKey = (id: string, move: string, copy: number) =>
    `told:${fight.round}:${fight.page.length}:${id}:${move}:${copy}`;
  const definition = party.definition;
  if (!definition.combat) return [];
  const told = toldFight(definition, fight, party, foes);
  if (!told) return [];
  const { encounter } = told;
  const state = toldDirector(party, fight, foes, told);
  const nameOf = (id: string) => encounter.combatants.find((one) => one.id === id)?.name ?? id;
  return foes.flatMap((of) => {
    const seen = new Set<string>();
    const moves: string[] = [];
    const rolls: FoeRoll[] = [];
    const self = encounter.combatants.find((one) => one.id === of.id);
    // Whoever is asked is up: only the one whose turn it is has anything to do.
    encounter.turn = Math.max(0, encounter.order.indexOf(of.id));
    for (const { candidate, parts } of rankRulesetChoices(definition, state, encounter, of.id, 24)) {
      const { option, choice } = candidate.action;
      if (option.kind === "end-turn" || option.kind === "move" || seen.has(option.label) || moves.length >= MOVES)
        continue;
      seen.add(option.label);
      const harms = self?.actions.find((one) => one.label === option.label)?.damage;
      // (a story has no squares to walk to)
      const why = rulesetSuggestionReason(encounter, candidate, parts).replace(/(?:; )?after walking to \S+$/u, "");
      const at = (choice.targetIds ?? []).filter((id) => id !== of.id).map(nameOf);
      // The dice of that move, thrown now: a Game Master with no numbers made them up, or had a foe hurt somebody without
      // a roll. The same page always throws the same. A move that only makes a choice
      // for later, or waits on an answer, has nothing to say yet.
      const thrown = copiesOf(of.foe)
        .map((copy) => {
          const random = marinaraRandom(diceKey(of.id, option.id, copy));
          try {
            const roller = (sides: number) => 1 + Math.floor(random() * sides);
            const events = choiceThrown(definition, encounter, choice, roller);
            rolls.push(...foeRoll(definition, option.label, events, nameOf));
            return rulesetFightTold(events, nameOf)
              .join(" ")
              .replace(/^Round \d+: |\.$/gu, "");
          } catch (error) {
            logger.debug(error, "[game/narrated] A foe's move could not be thrown");
            return "";
          }
        })
        .filter(Boolean);
      moves.push(
        `${option.label}${harms ? damageKind(definition, harms.type) : ""}${at.length ? ` at ${at.join(", ")}` : ""}${!why || why === "this is the best remaining option" ? "" : ` (${why})`}${thrownText(thrown)}`,
      );
    }
    const defense =
      rulesetAttackDice(definition) === "over"
        ? encounter.combatants.find((one) => one.id === of.id)?.defense
        : undefined;
    const { value, max } = self ? rulesetCombatHealth(definition, definition.combat!, self) : { value: 0, max: 0 };
    return listed(
      of,
      moves,
      defense,
      max > 0 ? healthTold(of.foe, value, max) : undefined,
      rolls.length ? { rolls } : {},
    );
  });
}

/** The foes of a told fight one by one, each with a name of its own: "3 orcs" are Orc 1, Orc 2 and Orc 3. */
function toldOneByOne(fight: NarratedFight): NarratedFight {
  const taken = new Map<string, number>();
  const foes = fight.foes.flatMap((foe) => {
    const count = Math.max(1, foe.count ?? 1);
    const same = fight.foes.filter((one) => nameKey(one.name) === nameKey(foe.name)).length;
    if (count === 1 && same === 1) return [{ ...foe, count: undefined }];
    const one = toldFoeOne(foe.name);
    const name = one.charAt(0).toUpperCase() + one.slice(1);
    return Array.from({ length: count }, () => {
      let at = (taken.get(nameKey(name)) ?? 0) + 1;
      // (two more orcs beside "Orc 1" are not Orc 1 again)
      while (fight.foes.some((other) => nameKey(other.name) === nameKey(`${name} ${at}`))) at++;
      taken.set(nameKey(name), at);
      return { ...foe, name: `${name} ${at}`, from: foe.name, count: undefined };
    });
  });
  return { ...fight, foes: foes.slice(0, TOLD_FOES_MAX) };
}

/**
 * The next round of a told fight on numbers, thrown by the Engine: what the party's actions do and what every foe does.
 * Null where the ruleset has no fights on numbers, or no numbers for a foe it doesn't know.
 */
export async function narratedRound(
  fight: NarratedFight,
  party: NarratedParty,
  asked?: string,
): Promise<ToldRound | null> {
  const { definition } = party;
  if (!definition.combat || !party.cards.length) return null;
  const each = toldOneByOne(fight);
  const known = new Map(meantFoes(each, party, TOLD_FOES_MAX).map((one) => [one.id, one]));
  // Whoever the ruleset has no creature for fights with the usual numbers of a foe fit for this party.
  const plain = fittingTier(party, each.foes.length);
  const foes = each.foes.slice(0, TOLD_FOES_MAX).flatMap((foe, at): ToldFighter[] => {
    const id = `foe${at + 1}`;
    const creature = known.get(id)?.creature ?? (plain ? { tier: plain } : undefined);
    return creature ? [{ id, foe, creature }] : [];
  });
  if (!foes.length || foes.length < each.foes.length) return null;
  const told = toldFight(definition, each, party, foes);
  if (!told) return null;
  const members = partyMembers(party);
  const held = toldFoesHeld(fight.page);
  /** What the last page says is on a foe, by its own name or by that of the group it stood in. */
  const heldBy = (foe: NarratedFight["foes"][number]) =>
    held.get(nameKey(foe.name)) ?? (foe.from ? held.get(nameKey(foe.from)) : undefined) ?? [];
  const still = new Map<string, string[]>();
  const { encounter } = told;
  const shaken: ToldShaken[] = [];
  /** The save against what holds somebody, thrown as the turn before this one ended: whether they are free of it. */
  const freed = (one: RulesetCombatant | undefined, who: string, item: string, seed: string) => {
    const { label, saves, save } = heldRead(item);
    const random = marinaraRandom(`held:${fight.round}:${fight.page.length}:${seed}:${label}`);
    const { resolution } = definition;
    const id = save && definition.sheet.saves.find((entry) => quotedLabel(entry.label) === save.label)?.id;
    if (!saves || !save || !id || !one || resolution.kind !== "dice-sum") {
      const free = random() < 0.5;
      if (saves) shaken.push({ who, label, free });
      return free;
    }
    let total = one.saves[id] ?? 0;
    const { count, sides, faces } = resolution.dice;
    for (let die = 0; die < count; die++) {
      const face = 1 + Math.floor(random() * sides);
      total += faces ? (faces[face - 1] ?? 0) : face;
    }
    const free = total >= save.against;
    shaken.push({ who, label, free, roll: { total, against: save.against } });
    return free;
  };
  // What still holds a foe from the last reply: as long as it lasts, or until it may shake it off or get up.
  for (const { id, foe } of foes) {
    const one = encounter.combatants.find((unit) => unit.id === id);
    for (const item of heldBy(foe)) {
      if (toldMemory(item)) continue;
      const { label, rounds, saves, waits } = heldRead(item);
      const condition =
        definition.sheet.live.conditions.find((entry) => quotedLabel(entry.label) === label)?.id ??
        definition.combat.conditions?.find((entry) => entry.condition === label)?.condition;
      if (!one || !condition) continue;
      const rule = definition.combat.conditions?.find((entry) => entry.condition === condition);
      // (a save that waits for a wound is not made before one)
      const lasts = waits || (!saves && (rounds !== undefined || rule?.effects?.includes("cannot-act")));
      if (!lasts && freed(one, foe.name, item, id)) continue;
      one.tracked.push({ condition, rounds: rounds ?? 1, source: members[0]!.id });
      still.set(id, [...(still.get(id) ?? []), saveWaits(item)]);
    }
  }
  // And what everybody has used up in this fight so far.
  const memory = new Map<string, string[]>();
  for (const one of encounter.combatants) {
    const foe = foes.find(({ id }) => id === one.id)?.foe;
    const name = members.find(({ id }) => id === one.id)?.name;
    const on = foe ? heldBy(foe) : name ? held.get(nameKey(name)) : undefined;
    const items = (on ?? []).filter((item) => toldMemory(item));
    for (const item of items) {
      const { what, id, count } = toldMemory(item)!;
      if (what === "used" && one.uses[id] !== undefined) one.uses[id] = Math.max(0, one.uses[id] - count);
      const again = what === "waits" && one.actions.find((action) => action.id === id)?.recharge;
      if (again) {
        const random = marinaraRandom(`again:${fight.round}:${fight.page.length}:${one.id}:${id}`);
        const { count: dice, sides } = again.dice;
        const thrown = Array.from({ length: dice }, () => 1 + Math.floor(random() * sides));
        if (thrown.reduce((sum, die) => sum + die, 0) < again.from) one.spent.push(id);
      }
      if (what === "paid" && one.sheet) {
        const { build, live, items: carried } = one.sheet;
        const spent = applyRulesetSheetOp(
          definition,
          build,
          live,
          { op: "spend", pool: id, amount: count },
          undefined,
          carried,
        );
        if (spent.ok) one.sheet = { ...one.sheet, live: spent.live };
      }
    }
    if (items.length) memory.set(one.id, items);
  }
  const state = toldDirector(party, fight, foes, told);
  const player = members.find((one) => nameKey(one.name) === nameKey(party.playerName ?? ""))?.id ?? members[0]!.id;
  const passing = new Map(
    members.flatMap(({ id, name }) => {
      // Their save at the end of this turn, where one may end it: it is off once the round is over.
      const items = held.get(nameKey(name))?.map((item) => {
        if (toldMemory(item) || !heldRead(item).saves || heldRead(item).waits) return item;
        const one = encounter.combatants.find((unit) => unit.id === id);
        return freed(one, name, item, name) ? `${heldRead(item).label} for 1 rounds` : saveWaits(item);
      });
      return items ? [[name, items] as const] : [];
    }),
  );
  return throwToldRound({
    definition,
    state,
    encounter,
    cards: new Map(members.map(({ id }, at) => [id, party.cards[at]!])),
    player,
    asked,
    seed: `round:${fight.round}:${fight.page.length}`,
    passing,
    shaken,
    counted: new Map(
      foes.map(({ foe, id }) => {
        const one = encounter.combatants.find((unit) => unit.id === id)!;
        const { value, max } = rulesetCombatHealth(definition, definition.combat!, one);
        return [id, { ...healthTold(foe, value, max), held: still.get(id) ?? [], memory: memory.get(id) ?? [] }];
      }),
    ),
    fallen: fight.out.reduce((sum, name) => sum + Number(/^\d+/u.exec(name)?.[0] ?? 1), 0),
  });
}

const quotedLabel = (label: string) => label.replace(/["[\]]/gu, "").trim();

/** How many successes a told attack's harm is thrown for: this many, and more. */
const SUCCESSES = 5;

/**
 * What the party's blows do in a system of dice pools, by the successes of the attack and to each kind of foe: the harm
 * was thrown for every number of successes and the foe's soak is off it. A Game Master added the damage dice up like a
 * sword's and forgot the soak. Empty for any other system.
 */
export function narratedPoolAttacksText(fight: NarratedFight, party: NarratedParty): string {
  const definition = party.definition;
  const { resolution } = definition;
  const symbols = resolution.kind === "symbol-pool" ? definition.combat?.symbols : undefined;
  if (!definition.combat || (resolution.kind !== "dice-pool" && !symbols)) return "";
  const foes = meantFoes(fight, party);
  const told = foes.length && party.cards.length ? toldFight(definition, fight, party, foes) : null;
  if (!told) return "";
  const { encounter } = told;
  const sides = resolution.kind === "dice-pool" ? resolution.die.sides : 0;
  // The attack's own dice are the player's to roll, so they are laid out here: so many that count, the rest that do not.
  const [counts, fails] = [Math.max(1, sides - 1), Math.min(sides, 2)];
  const lines = partyMembers(party).flatMap(({ id, name }) => {
    encounter.turn = Math.max(0, encounter.order.indexOf(id));
    const self = encounter.combatants.find((one) => one.id === id);
    const actions = (self?.actions ?? []).filter((one) => one.kind === "attack" && one.damage).slice(-6);
    const options = rulesetCombatOptions(definition, encounter, id);
    const harmBySuccesses = (foe: string, optionId: string, seed: string, flat = 0) => {
      // Symbols throw nothing for harm: the weapon's number, more for each net success, less the soak.
      if (symbols) {
        const soak = encounter.combatants.find((one) => one.id === foe)?.soak?.all ?? 0;
        const { perSuccess, counts: which } = symbols.damage;
        return Array.from({ length: SUCCESSES }, (_, at) =>
          Math.max(0, flat + perSuccess * (which === "all" ? at + 1 : at) - soak),
        );
      }
      const blow = (dice: number, successes: number) => {
        const random = marinaraRandom(seed);
        let thrown = 0;
        return choiceThrown(definition, encounter, { actorId: id, optionId, targetIds: [foe] }, (die) => {
          thrown += 1;
          return thrown <= dice ? (thrown <= successes ? counts : fails) : 1 + Math.floor(random() * die);
        });
      };
      // How many dice the attack is, from one on which none counted.
      const pool = blow(Infinity, 0).flatMap((event) => (event.type === "attack" ? [event.rolls.length] : []))[0] ?? 1;
      let most = 0;
      return Array.from({ length: SUCCESSES }, (_, at) => {
        const harm = blow(pool, Math.min(pool, at + 1)).reduce(
          (sum, event) => sum + (event.type === "damage" && event.targetId === foe ? event.dealt : 0),
          0,
        );
        return (most = Math.max(most, harm));
      });
    };
    const each = actions.flatMap((action) => {
      const option = options.find((one) => one.kind === "attack" && one.id === action.id);
      if (!option) return [];
      const against = foes.flatMap((of) => {
        const random = `pool:${fight.round}:${fight.page.length}:${id}:${action.id}:${of.id}`;
        try {
          return [
            `${foes.length > 1 ? `${toldFoeOne(of.foe.name)} ` : ""}${harmBySuccesses(of.id, option.id, random, action.damage?.flat).join("/")}`,
          ];
        } catch (error) {
          logger.debug(error, "[game/narrated] A party member's blow could not be thrown");
          return [];
        }
      });
      const kind = damageKind(definition, action.damage?.type);
      return against.length ? [`${action.label}${kind}: ${against.join(", ")}`] : [];
    });
    return each.length ? [`- ${name}: ${each.join("; ")}.`] : [];
  });
  return lines.length
    ? [
        `WHAT THE PARTY'S BLOWS DO. The harm of each weapon is already ${symbols ? "worked out" : "thrown"} for this reply, with the foe's soak off it: the numbers stand for 1, 2, 3, 4 and ${SUCCESSES} or more ${symbols ? "net " : ""}successes on the attack roll. Take that number from the foe's health, and never roll damage or soak yourself. No successes is a miss.`,
        ...lines,
      ].join("\n")
    : "";
}

/** How the party's attacks are rolled in the story, and with what. Empty for a ruleset whose attacks are no such roll. */
export function narratedPartyAttacksText(
  party: Pick<NarratedParty, "definition" | "cards" | "live"> & Partial<Pick<NarratedParty, "partyCatalogs">>,
  fight?: Pick<NarratedFight, "round" | "page">,
): string {
  const thrown = (card: string, attack: { label: string; damage: string }) => {
    const dice = fight && toldHitsThrown(party.definition, fight, card, attack);
    return dice
      ? ` [damage thrown: ${dice.hits.join(", ")}${dice.critical ? `; critical hit: ${dice.critical}` : ""}]`
      : "";
  };
  const live = Object.fromEntries(Object.entries(party.live ?? {}).map(([name, one]) => [nameKey(name), one]));
  const lines = party.cards.flatMap((card) => {
    const read = rulesetSheetAttacks(
      party.definition,
      { ...card, live: live[nameKey(card.name)] },
      party.partyCatalogs,
    );
    if (!read?.attacks.length) return [];
    const strikes = Math.max(1, ...read.attacks.map((one) => one.strikes ?? 1));
    // (a cleric's Guiding Bolt was rolled with no bonus at all)
    const each = [
      ...read.attacks.filter((one) => !one.spell).slice(0, 5),
      ...read.attacks.filter((one) => one.spell).slice(0, 4),
    ].map(
      (one) =>
        `${one.label} (${one.toHit < 0 ? "" : "+"}${one.toHit} to hit, ${one.damage} damage)${thrown(card.name, one)}`,
    );
    return [
      `- ${card.name}: defense ${read.defense}; ${strikes > 1 ? `${strikes} weapon attacks with one action; ` : ""}${each.join("; ")}.`,
    ];
  });
  if (!lines.length) return "";
  return [
    'THE PARTY\'S ATTACKS. Roll an attack as a check named after the weapon, against the foe\'s defense: [skill_check: skill="the weapon" dc="the foe\'s defense" who="the attacker"]. The Engine adds the bonus to hit by itself. A hit does the weapon\'s damage.',
    ...(lines.some((line) => line.includes(" weapon attacks with one action; "))
      ? [
          "Whoever has several weapon attacks with one action makes all of them when they attack, each with its own check, unless the first ones already ended it.",
        ]
      : []),
    ...(lines.some((line) => line.includes("[damage thrown: "))
      ? [
          `The numbers behind "damage thrown" are already rolled for this reply: the first attack with that weapon does the first number if it hits, the second attack the second whether the first hit or missed, and a critical hit the number named so. The Engine shows the player the same number on the dice card.${lines.some((line) => line.includes("; critical hit: ")) ? " Write an attack's outcomes as a branch block, with a third passage after [on success]: [on critical], which tells the blow with the critical number. The engine keeps it in place of the success passage when the roll is a critical hit." : ""} Take off what armor stops, where the rules have it do so.`,
        ]
      : []),
    ...lines,
  ].join("\n");
}

/** The rest of the party, who fight on their own in a told fight: a companion stood by for a whole one. Empty for somebody alone. */
export function narratedCompanionsText(party: Pick<NarratedParty, "cards" | "playerName">): string {
  const player = nameKey(party.playerName ?? party.cards[0]?.name ?? "");
  const names = party.cards.map((card) => card.name).filter((name) => nameKey(name) !== player);
  if (!names.length) return "";
  return `THE PARTY'S COMPANIONS. ${names.join(", ")} fight${names.length === 1 ? "s" : ""} beside the player. In every reply of this fight, each of them who can still act does something of their own: an attack, cover, or help for a friend. Roll each attempt with its own check and who="their name", and tell how it went in the same reply.`;
}

/** The defense of the first foe the list above names one for: what an attack is rolled against whose tag wrote none. */
export const narratedFoeDefense = (told: string | undefined): number | undefined => {
  const found = /^- .*?, defense (\d+)[:,]/mu.exec(told ?? "")?.[1];
  return found && Number(found) > 0 ? Number(found) : undefined;
};

/**
 * How a wound told in a Narrated fight reaches the sheet, in this ruleset's own command. ("his good fist is pounding at Cal's ribs" and Blood spent for strength, with both sheets untouched.)
 */
export function narratedHarmText(
  definition: RulesetDefinition,
  /** The Engine writes the harm of the fight itself. */
  thrown = false,
): string {
  const { pools, tracks } = definition.sheet.live;
  const ofFight = definition.combat?.health;
  const poolId = ofFight && "pool" in ofFight ? ofFight.pool : undefined;
  const trackIds = ofFight && "track" in ofFight ? [ofFight.track] : [];
  const marks = trackIds.flatMap((id) => {
    const track = tracks.find((one) => one.id === id);
    if (!track) return [];
    const kinds = track.kinds ?? [];
    const kind = kinds.length ? ` kind="${kinds.map((one) => one.id).join("|")}"` : "";
    const box = track.boxes && track.fill === "indexed" ? ' box="N"' : "";
    return kinds.length && (track.levels || track.boxes)
      ? [
          `[sheet: who="Name" op="damage" track="${track.label}"${kind} ${box ? box.trim() : 'amount="N"'} from="Enemy: Attack"]`,
        ]
      : [`[sheet: who="Name" op="track" track="${track.label}" by="+N"]`];
  });
  const pool = pools.find((one) => one.id === poolId);
  const commands = pool
    ? [`[sheet: who="Name" op="damage" pool="${pool.label}" amount="N" from="Enemy: Attack"]`]
    : marks;
  if (!commands.length) return "";
  if (thrown)
    return `OTHER HARM IN THIS FIGHT. Only for harm that comes from no foe's attack and no [act: ...], such as a fall or a fire, write ${commands.join(" or ").replace("Enemy: Attack", "A fall")} yourself.`;
  return [
    `WOUNDS IN THIS FIGHT. The sheets change only by command. When an enemy's attack hurts a party member, write ${commands.join(" or ")} in the same reply, with an amount that fits the attack and the target's protection. If you write no command, describe the attack as missing, blocked or doing no real harm.`,
    ...(pools.length
      ? [
          `When a party member uses up something their sheet counts, write [sheet: who="Name" op="spend" pool="Pool" amount="N"] in the same reply.`,
        ]
      : []),
  ].join("\n");
}

/** Who of the party is dying in this reply, and the save the Engine threw for them. */
export interface NarratedSave {
  name: string;
  /** What the save came to. */
  last: number;
  successes: number;
  failures: number;
  /** The save itself brings them to. */
  wakes: boolean;
  out: "dying" | "stable" | "failed";
  /** The commands the Engine writes on their sheet for it. */
  sheet: string;
  /** The same for the player's own list of the round. */
  line: GameFightLine;
}

/**
 * One dying save for each of the party who lies there dying, on top of what their sheet already counts. The Engine writes
 * it on the sheet itself: a Game Master told to write it was refused the failures, and forgot a second fighter's saves
 * altogether. The same page always throws the same.
 */
export function narratedSavesThrown(
  party: Pick<NarratedParty, "definition" | "cards" | "live">,
  replies: readonly string[],
  deadly = false,
): NarratedSave[] {
  const { combat, sheet } = party.definition;
  const dying = combat?.dying;
  const health = combat?.health && "pool" in combat.health ? combat.health.pool : undefined;
  const label = sheet.live.pools.find((one) => one.id === health)?.label;
  if (dying?.kind !== "saves" || !label) return [];
  const live = Object.fromEntries(Object.entries(party.live ?? {}).map(([name, one]) => [nameKey(name), one]));
  return party.cards.flatMap((card) => {
    const state = live[nameKey(card.name)];
    const now = readRulesetLive(party.definition, card.build, state, card.items);
    const pool = now.pools.find((one) => !one.listId && one.key === health);
    if (!pool || pool.value > 0 || state?.stable) return [];
    const counted = (id: string) => {
      const track = now.tracks.find((one) => one.id === id);
      return { label: track?.label ?? id, value: track?.value ?? 0, max: track?.max || 3 };
    };
    const [good, bad] = [counted(dying.successes), counted(dying.failures)];
    if (bad.value >= bad.max) return [];
    const random = marinaraRandom(`dying:${nameKey(card.name)}:${replies.length}:${replies.at(-1)?.length ?? 0}`);
    let last = 0;
    for (let die = 0; die < dying.dice.count; die++) last += 1 + Math.floor(random() * dying.dice.sides);
    const [top, bottom] = [last === dying.dice.sides, last === 1].map((one) => one && dying.dice.count === 1);
    const wakes = !!top && dying.naturals.max === "revive-1";
    let [successes, failures] = [good.value, bad.value];
    if (bottom && dying.naturals.min === "two-failures") failures = Math.min(bad.max, failures + 2);
    else if (last >= dying.succeedAt || (top && dying.naturals.max !== "none")) successes += 1;
    else failures += 1;
    const out = wakes || successes >= good.max ? "stable" : failures >= bad.max ? "failed" : "dying";
    const mark = (track: string, to: number) =>
      `[sheet: who="${card.name}" op="track" track="${track}" to="${to}" thrown="${last}"]`;
    const [kept, at] = failures > bad.value ? [bad, failures] : [good, successes];
    return [
      {
        name: card.name,
        line: {
          who: card.name,
          what: kept.label,
          results: [
            {
              to: card.name,
              rolls: [
                {
                  total: last,
                  against: dying.succeedAt,
                  result: kept === good ? ("saves" as const) : ("fails" as const),
                },
              ],
              ...(wakes ? { healed: 1 } : { text: `${at} of ${kept.max}` }),
            },
          ],
        },
        last,
        successes,
        failures,
        wakes,
        out,
        sheet: wakes
          ? `[sheet: who="${card.name}" op="restore" pool="${label}" amount="1" thrown="${last}"]`
          : // (where nobody dies, whoever fails the last one lies there stable, and no more saves are thrown)
            out === "stable" || (out === "failed" && !deadly)
            ? mark(good.label, good.max)
            : failures > bad.value
              ? mark(bad.label, failures)
              : mark(good.label, successes),
      },
    ];
  });
}

/**
 * Who of the party lies at no health, and what becomes of them. A fighter at 0 of 12 stayed on his feet, and his death
 * save was rolled as his friend's Medicine check, which failed and brought him back.
 */
export function narratedDownText(
  party: Pick<NarratedParty, "definition" | "cards" | "live">,
  replies: readonly string[],
  deadly = false,
): string {
  const { definition } = party;
  const { combat, sheet } = definition;
  // Health as a wound track: the last box filled is the same as no health left.
  const boxes = combat?.health && "track" in combat.health ? combat.health.track : undefined;
  const wounds = sheet.live.tracks.find((one) => one.id === boxes);
  if (wounds) {
    const last = wounds.levels?.at(-1)?.label;
    const stands = Object.fromEntries(Object.entries(party.live ?? {}).map(([name, one]) => [nameKey(name), one]));
    const out = party.cards.filter((card) => {
      const track = readRulesetLive(definition, card.build, stands[nameKey(card.name)], card.items).tracks.find(
        (one) => one.id === boxes,
      );
      return !!track && track.max > 0 && track.value >= track.max;
    });
    return [
      `ALL ${wounds.label.toUpperCase()} MARKED. A party member whose ${wounds.label} is marked to its last level${last ? ` (${last})` : ""} falls in that same reply: they do not stay standing, and the choices you offer are for somebody who can still act. Only healing brings them back up.`,
      ...out.map((card) => `- ${card.name} lies on the ground: no action, no speech and no choices of their own.`),
    ].join("\n");
  }
  const health = combat?.health && "pool" in combat.health ? combat.health.pool : undefined;
  const label = sheet.live.pools.find((one) => one.id === health)?.label;
  if (!combat || !health || !label) return "";
  const dying = combat.dying;
  const saves = narratedSavesThrown(party, replies, deadly);
  const condition = dying && "condition" in dying ? dying.condition : undefined;
  const lying = sheet.live.conditions.find((one) => one.id === condition)?.label;
  const live = Object.fromEntries(Object.entries(party.live ?? {}).map(([name, one]) => [nameKey(name), one]));
  const lines = party.cards.flatMap((card) => {
    const now = readRulesetLive(definition, card.build, live[nameKey(card.name)], card.items);
    const pool = now.pools.find((one) => !one.listId && one.key === health);
    if (!pool || pool.value > 0) return [];
    const lies = `${card.name} is at 0 ${label} and lies on the ground: no action, no speech and no choices of their own`;
    const thrown = saves.find((one) => one.name === card.name);
    if (!thrown) return [`- ${lies}.`];
    if (thrown.wakes)
      return [
        `- ${card.name} was at 0 ${label}, and the save thrown for them is a ${thrown.last}: they come to, with 1 ${label}.`,
      ];
    if (thrown.out === "stable")
      return [`- ${lies}. Their dying saves have succeeded: they are stable and no longer dying.`];
    if (thrown.out === "failed")
      return [
        `- ${lies}. Their dying saves have failed: ${deadly ? "they die in this reply" : "nobody dies in this game, so they are out of this fight, badly hurt but alive"}.`,
      ];
    return [
      `- ${lies}. They are dying. The death save thrown for this reply is a ${thrown.last}, which makes successes ${thrown.successes}, failures ${thrown.failures}. In this reply, say in one short sentence that they get better or worse by it.`,
    ];
  });
  return [
    `NOBODY STANDS AT 0 ${label.toUpperCase()}. A party member whose ${label} reach 0 falls in that same reply${lying ? ` (write [sheet: who="Name" op="condition" condition="${lying}" state="on"])` : ""}: they do not stay standing, and the choices you offer are for somebody who can still act. Only healing brings them back up. A friend's check to steady them stops the dying and gives no ${label}; when it fails, nothing changes. When nobody of the party is left standing, the fight is lost: tell what the enemies do with them. Somebody at 0 wakes only with ${label} again: when the story wakes them later, write [sheet: who="Name" op="restore" pool="${label}" amount="1"] in that reply. Whatever the enemies take from them leaves their bags only by [inventory: action="remove" item="Item" count="1" who="Name"], one for each thing taken; anything else they still have.`,
    ...(dying?.kind === "saves"
      ? [
          "The Engine throws the dying saves and marks them on the sheet. Never roll one yourself, and write no command for one.",
        ]
      : []),
    ...lines,
  ].join("\n");
}

/** The same for a game, from its replies so far. Never in the way of a reply: what goes wrong is logged, and nothing is said. */
export async function narratedFoesText(
  db: DB,
  chatId: string,
  meta: Record<string, unknown>,
  replies: readonly string[],
  live: RulesetLiveStates | null,
  /** What the player just wrote. */
  said?: string,
  /** The bag the turn starts with, and the reply it tells anew. */
  turn: { carried?: GameInventoryStack[]; regenerateMessageId?: string | null } = {},
): Promise<{
  text: string;
  saves?: NarratedSave[];
  attacks?: ToldFightAttacks;
  rolls?: FoeRoll[];
  round?: ToldRound;
}> {
  const fight = narratedFightNow(replies);
  if (!fight) return { text: narratedFoughtText(replies) };
  try {
    const resolved = resolveGameRuleset(meta, await loadRulesetRegistry(db));
    if (resolved.status !== "ok" || !resolved.definition.combat) return { text: "" };
    const { definition, packageId } = resolved;
    const [bestiary, sheets] = await Promise.all([
      loadBestiary(packageId, definition, new Set()),
      loadGameRulesetSheetContext(db, chatId, undefined, turn.regenerateMessageId, undefined, turn.carried),
    ]);
    const creatures = toldCreatures(definition, bestiary);
    if (!sheets || (!creatures.length && !definition.combat?.threat?.tiers?.length)) return { text: "" };
    const away = new Set((sheets.away ?? []).map(nameKey));
    const cards = sheets.cards.filter((card) => !away.has(nameKey(card.name)));
    const lists = new Set(cards.flatMap((card) => rulesetCatalogIdsForBuild(definition, card.build)));
    const party: NarratedParty = {
      definition,
      cards,
      rawCards: meta.gameCharacterCards,
      playerName: sheets.playerName,
      live,
      partyCatalogs: await loadFightCatalogs(packageId, definition, (catalog) => lists.has(catalog.id)),
      bestiary,
      creatures,
      difficulty: normalizeGameDifficulty((meta.gameSetupConfig as { difficulty?: unknown } | undefined)?.difficulty),
    };
    const deadly = (meta.gameSetupConfig as { permadeath?: unknown } | undefined)?.permadeath === true;
    const round = await narratedRound(fight, party, said).catch((error: unknown) => {
      logger.warn(error, "[game/narrated] chatId=%s: the round could not be thrown", chatId);
      return null;
    });
    const likely = round ? [] : narratedFoesLikely(fight, party);
    const text = [
      ...(round
        ? [
            toldRoundText(round),
            fight.out.length ? `ALREADY OUT OF THIS FIGHT: ${fight.out.join("; ")}. None of them comes back.` : "",
          ]
        : [
            narratedFoesPromptText(likely),
            narratedOutText(fight),
            narratedPartyAttacksText(party, fight),
            narratedPoolAttacksText(fight, party),
            narratedCompanionsText(party),
          ]),
      narratedHarmText(definition, !!round),
      narratedDownText(party, replies, deadly),
    ]
      .filter(Boolean)
      .join("\n\n");
    return {
      text,
      ...(round ? { round } : {}),
      saves: narratedSavesThrown(party, replies, deadly),
      attacks: { round: fight.round, page: fight.page, catalogs: party.partyCatalogs, made: new Map() },
      rolls: likely.flatMap((one) => one.rolls ?? []),
    };
  } catch (error) {
    logger.warn(error, "[game/narrated] chatId=%s: the foes' likely actions could not be worked out", chatId);
    return { text: "" };
  }
}

/** The block of the Game Master's prompt. Empty with nothing to say. */
export function narratedFoesPromptText(likely: readonly Likely[]): string {
  if (!likely.length) return "";
  return [
    "WHAT THE FOES ARE LIKELY TO DO NEXT (the Engine's own tactics, read from their moves, their wounds and the party's sheets; the likeliest first):",
    ...likely.map(
      (one) =>
        `- ${one.count && one.count > 1 ? `each of the ${one.count} ${one.name}` : one.name}${
          one.creature.toLowerCase() === one.name.toLowerCase() ? "" : ` (${one.creature})`
        }${one.defense !== undefined ? `, defense ${one.defense}` : ""}${
          one.health
            ? `, health ${one.health.value < one.health.max ? `${one.health.value} of ` : ""}${one.health.max}`
            : ""
        }: ${one.moves.map((move, at) => `${at + 1}. ${move}`).join("; ")}.${
          // (three bandits all did the same to the same hero)
          one.count && one.count > 1 && one.moves.length > 1
            ? ` ${Array.from({ length: Math.min(THROWN, one.count) }, (_, copy) => `#${copy + 1} does ${(copy % 2) + 1}`).join(", ")}, unless the story says otherwise.`
            : ""
        }`,
    ),
    ...(likely.some((one) => one.moves.some((move) => move.includes("[dice thrown: ")))
      ? [
          `Where a move says "dice thrown", the Engine has already rolled it for this reply: if the foe does that, tell exactly that result (who was hit or missed), and use the number in brackets as the damage in the sheet command. Tell a hit marked "a critical hit" as a critical hit, in those words. Never let a foe hurt somebody whom those dice missed, and never roll for a foe again.`,
        ]
      : []),
    ...(likely.some((one) => one.health)
      ? [
          "Count the harm the party does. Take each hit's damage from that foe's health. A foe with none left is out of the fight: it falls in that same reply, and never acts or stands again. In [foes: ...] leave out whoever is out of the fight, and write what a hurt one has left, each on its own, such as [foes: raider (3 of 7 health left); raider]. Give the exact number of each kind, and the health of every one of them. The health in the list above is right, whatever an earlier reply wrote: count on from it. Write only numbers there, never words such as \"less your blow\". When a check in the same reply decides a foe's health, write the whole [foes: ...] tag inside each passage of that check's branch block, with the numbers of that outcome.",
        ]
      : []),
    "Have each foe that can still fight do one of these in this reply, or something else where the story gives it a better reason. Several of a kind need not all do the same. Tell it as part of the scene, never as a list or in these words.",
  ].join("\n");
}
