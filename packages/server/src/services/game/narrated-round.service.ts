// One round of a fight the Game Master tells, thrown by the Engine before the telling. What each of the party could do and
// what each foe does next is played out beside the story by the fight engine, on the sheets as they stand. The Game Master
// tells it and names what the party did with [act: ...]; the Engine then writes the wounds, what it cost and the foes'
// health. Left to the Game Master, half of a fight's numbers were wrong or made up.
import {
  createInventoryTagRegex,
  parseInventoryTagBody,
  applyRulesetCombatChoice,
  applyRulesetSheetOp,
  planRulesetCombatCost,
  marinaraRandom,
  readRulesetLive,
  RULESET_ENGINE_SPENDS_OPTION,
  RULESET_PASS_OPTION,
  rulesetCombatHealth,
  rulesetCombatOptions,
  rulesetKeptMoment,
  rulesetCombatStanding,
  rulesetItemUseLeft,
  rulesetLoaded,
  rulesetOptionTargets,
  rulesetWindowOptions,
  serializeResolvedSkillCheckTag,
  withRulesetPlanMemo,
  type GameFightLine,
  type GameFightResult,
  type GameFightRound,
  type RulesetCombatant,
  type RulesetCombatChoice,
  type RulesetCombatEvent,
  type RulesetCombatOption,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetFightItemChange,
  type RulesetLiveState,
  type SkillCheckResult,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import type { CombatDirectorState } from "./combat-director.service.js";
import { pickRulesetChoice, rankRulesetChoices } from "./ruleset-combat-director.service.js";
import { rulesetDefenseLabel } from "./skill-check-resolution.service.js";

/** How many actions of each party member are thrown, and how often an attack is. */
const ACTIONS = 14;
const ATTACKS = 8;
/** Most things one foe does in its turn. */
const FOE_ACTS = 4;
/** Rounds that what is put on somebody lasts at most, to be over once the fight is. */
const PASSING = 360;
/** Rounds left that are worth telling. */
const COUNTED = 20;
/** Rounds that something on a foe with no end of its own lasts, and that a spell somebody holds on to does. */
const [ENDLESS, HELD_ON] = [3, COUNTED / 2];

type Card = RulesetSheetReader;
interface RulesetSheetReader {
  name: string;
  build: Parameters<typeof readRulesetLive>[1];
  items?: Parameters<typeof readRulesetLive>[3];
}

/** What one throw did to one of the fight. */
export interface ToldEffect {
  said: string;
  /** Harm to a foe, less what healed it. */
  harm: number;
  /** What the Engine writes on a party member's sheet. */
  sheet: string[];
  cards: SkillCheckResult[];
  /** What a foe now is, by the condition's name. */
  now?: string[];
  /** A foe that can do nothing more this round: asleep, held. */
  stops?: true;
  /** It brought somebody dying out of danger. */
  saved?: true;
  /** The same for the player's own list of the round. */
  shown?: Omit<GameFightResult, "to">;
  /** What it put on a party member that ends with the fight at the latest. */
  passing?: string[];
  /** The health past which it heals nobody: half of theirs, for a Preserve Life. */
  most?: number;
}

export interface ToldThrow {
  at: Map<string, ToldEffect>;
  /** What it cost, and did to whoever did it. */
  own: string[];
  /** The same by target, where it differs: a spell held on to that one foe resists and another does not. */
  ownAt?: ReadonlyMap<string, string[]>;
  /** What it brought whoever did it besides, for the player's list. */
  gains?: Omit<GameFightResult, "to">;
  /** The same in words for the Game Master: a footing lost, strength got back. */
  self?: string;
  /** What it took out of the item it was done with: a charge, a shot of its magazine. */
  item?: ToldItemSpent;
}

/** What is left in an item before a throw, and what the throw takes. */
interface ToldItemSpent {
  stack: RulesetFightItemChange["stack"];
  name: string;
  counts: "charges" | "loaded" | "usesLeft";
  /** Which of its further uses, by place. */
  more?: string;
  from: number;
  /** Below nothing for a reload. */
  by: number;
}

/** What one move of a foe writes. */
interface ToldBlow {
  sheet: string[];
  /** What it put on whom that ends with the fight at the latest. */
  passing?: Array<{ to: string; items: string[] }>;
  /** What the foe itself lost by it. */
  self?: number;
  /** What it did to foes, itself among them: harm, or below nothing what it healed. */
  mends?: Array<{ id: string; harm: number }>;
  /** For the player's own list of the round. */
  lines?: GameFightLine[];
  /** What the party did in answer to it, out of turn. */
  answers?: ToldAnswer[];
  /** The same without any answer, for whoever has none left when it comes. */
  tired?: ToldBlow;
  /** The same at one it fells, had they been healed enough before it to stay up. */
  healed?: ToldBlow;
}

/** What somebody did in answer to a foe's move: a shield raised, a blow parried. */
interface ToldAnswer {
  /** Who, by name. */
  by: string;
  line: GameFightLine;
  /** What of their turn it used up: 5e's reaction, of which there is one a round. */
  uses?: string;
  /** It stays up against the foes who come after. */
  lasts?: true;
  /** What it costs on the sheet. */
  sheet: string[];
}

export interface ToldAction {
  label: string;
  side: "foe" | "friend" | "self";
  /** At how many at once. */
  most: number;
  bonus?: true;
  /** The id of something with so many uses in a fight that no sheet counts. */
  limited?: string;
  /** The player's own words ask for it in this reply, and at whom, where they name one foe. */
  asked?: true;
  askedAt?: string;
  /** It takes the one action of the turn. */
  main?: true;
  /** It takes the place of one attack of the action, as 5e's shove does. */
  strike?: true;
  /** Attacks one use of it makes. */
  strikes: number;
  /** How many actions of the turn it takes, where a turn has several. */
  price?: number;
  /** It is an attack, each of a turn harder than the one before where a turn has several. */
  attack?: true;
  /** Using it gives another action in the same turn. */
  more?: true;
  /** What one attack with it shoots out of whose bag. */
  shoots?: { item: string; per: number; held: number };
  cost: string;
  throws: ToldThrow[];
}

export interface ToldRound {
  foes: Array<{
    id: string;
    name: string;
    value: number;
    max: number;
    /** Conditions it has as the round begins. */
    held: string[];
    /** What the fight's own rules remember of it to the next reply, as `toldMemory` reads it. */
    memory?: string[];
    /** What it puts on itself that lasts beyond this round. */
    gets?: string[];
    does: string[];
    effects: Array<
      { member: string } & ToldBlow & {
          /** What it writes instead where one of the party did this in the reply: "id:action@target". */
          unless?: Array<{ by: string } & ToldBlow>;
        }
    >;
  }>;
  party: Array<{
    id: string;
    name: string;
    down: boolean;
    /** They are down, and this is what they do once somebody brings them back up in this reply. */
    raised?: true;
    /** What they do first, by its label, which their other actions here already count. */
    ready?: string[];
    /** What they hold on to, the note on their sheet that says so, and what it keeps on others. */
    holds?: { note: string; conditions: string[] };
    /** Their health as the round begins. */
    health?: number;
    /** Every pool on their sheet but their health as the round begins, by its label. */
    pools?: Map<string, { value: number; max: number }>;
    /** What the player asks of them that they have and cannot do now, with why. */
    cannot?: string[];
    actions: ToldAction[];
  }>;
  /** How many actions a turn has, where that is more than one. */
  turns?: number;
  /** What this fight put on the party that ends with it, by whose it is. */
  passing?: Map<string, string[]>;
  /** Conditions that end as whoever has them is hurt. */
  wakes?: string[];
  /** Whose spell held somebody who has since saved free of it, and the note it stood in. */
  over?: Array<{ name: string; note: string }>;
  /** The saves made since the last reply against what holds somebody: a held orc walked free without a word. */
  shaken?: ToldShaken[];
  /** What comes of somebody at the end of the round: whether the dying live. */
  ends?: Array<{ id: string; member: string; said: string; sheet: string[]; going?: true }>;
}

export interface ToldShaken {
  who: string;
  label: string;
  free: boolean;
  /** The save, where its dice are known. */
  roll?: { total: number; against: number };
}

const key = (name: string) => name.trim().toLowerCase();
/** A name without the number that tells it from others of its kind. */
export const toldFoeKind = (name: string) =>
  name
    .replace(/\s*\([^)]*\)/gu, "")
    .replace(/[\s#]+\d+$/u, "")
    .trim();

/** What an attack shoots, plain ammunition first. */
function shotOf(
  action: { ammo?: { tag: string; per: number }; clip?: unknown; shots?: number } | undefined,
  items: Card["items"],
): Pick<ToldAction, "shoots"> {
  const { ammo } = action ?? {};
  if (!ammo || action?.clip) return {};
  const carried = (items ?? []).filter((held) => held.quantity > 0 && held.item.tags?.includes(ammo.tag));
  const stack = carried.find((held) => !held.item.ammoRider) ?? carried[0];
  if (!stack?.name) return {};
  const held = sum(carried.map(({ name, quantity }) => (name === stack.name ? quantity : 0)));
  return { shoots: { item: quoted(stack.name), per: action?.shots ?? ammo.per, held } };
}

/** What an action took out of the item it is done with, by how it stood before and after. */
function itemSpent(
  own: RulesetCombatant["actions"][number] | undefined,
  before: RulesetCombatant | undefined,
  after: RulesetCombatant | undefined,
): ToldItemSpent | undefined {
  if (!own || !before || !after) return undefined;
  const { clip, itemUse } = own;
  const [at, counts, left] = clip
    ? [clip.item, "loaded" as const, (one: RulesetCombatant) => rulesetLoaded(one, clip)]
    : itemUse && !itemUse.consumes && (itemUse.ownUses || itemUse.charges)
      ? [
          itemUse.item,
          itemUse.ownUses ? ("usesLeft" as const) : ("charges" as const),
          (one: RulesetCombatant) => rulesetItemUseLeft(one, itemUse),
        ]
      : [];
  const held = at === undefined ? undefined : before.sheet?.items?.[at];
  if (!held?.stack || !left || !counts) return undefined;
  const from = left(before);
  const by = from - left(after);
  const more = counts === "usesLeft" ? String(itemUse!.ownUses!.more) : undefined;
  return by
    ? { stack: held.stack, name: held.name ?? held.stack.ref, counts, from, by, ...(more ? { more } : {}) }
    : undefined;
}

const quoted = (text: string) => text.replace(/["[\]]/gu, "").trim();

/** Whoever is asked something in the middle of a move answers as the Engine's own fighters do. The player's character
 *  only takes what costs nothing: nobody asked them. */
function answered(
  definition: RulesetDefinition,
  state: CombatDirectorState,
  encounter: RulesetEncounterState,
  roller: (sides: number) => number,
  player: string | undefined,
  /** Whether nobody has an answer left. */
  mute = false,
): { encounter: RulesetEncounterState; events: RulesetCombatEvent[]; answers: ToldAnswer[] } {
  const events: RulesetCombatEvent[] = [];
  const answers: ToldAnswer[] = [];
  for (let asked = 0; encounter.window && asked < 16; asked++) {
    const { id: window, waiting, kind } = encounter.window;
    const actorId = waiting[0]!;
    const menu = rulesetWindowOptions(definition, encounter, actorId).filter(
      (option) => (actorId !== player || !option.cost) && (!mute || option.id === RULESET_PASS_OPTION),
    );
    const pass: RulesetCombatChoice = { actorId, optionId: RULESET_PASS_OPTION, targetIds: [], window };
    const choice =
      kind === "spend"
        ? menu.some((option) => option.id === RULESET_ENGINE_SPENDS_OPTION)
          ? { ...pass, optionId: RULESET_ENGINE_SPENDS_OPTION }
          : pass
        : menu.some((option) => option.id !== RULESET_PASS_OPTION)
          ? { ...(pickRulesetChoice(definition, state, encounter, actorId, menu)?.choice ?? pass), window }
          : pass;
    let step = applyRulesetCombatChoice(definition, encounter, choice, roller);
    if (step.events.some((event) => event.type === "refused"))
      step = applyRulesetCombatChoice(definition, encounter, pass, roller);
    else if (choice.optionId !== RULESET_PASS_OPTION && kind !== "spend") {
      const option = menu.find((one) => one.id === choice.optionId);
      const cost = costText(option?.cost);
      const before = encounter.combatants.find((one) => one.id === actorId);
      const after = step.state.combatants.find((one) => one.id === actorId);
      const uses = Object.keys(before?.budgets ?? {}).find(
        (id) => before!.budgets[id]! > 0 && (after?.budgets[id] ?? 0) <= 0,
      );
      if (option && before)
        answers.push({
          by: before.name,
          line: { who: before.name, what: option.label, answer: true, ...(cost ? { cost } : {}), results: [] },
          ...(uses ? { uses } : {}),
          ...((after?.tracked.length ?? 0) > before.tracked.length ? { lasts: true as const } : {}),
          sheet: [],
        });
    }
    encounter = step.state;
    events.push(...step.events);
  }
  return { encounter, events, answers };
}

const sum = (values: readonly number[]) => values.reduce((total, one) => total + one, 0);

/** The dice of an attack or a save, as the story's dice card shows them. Symbols have no card of their own here. */
function cardOf(
  definition: RulesetDefinition,
  event: Extract<RulesetCombatEvent, { type: "attack" | "save" | "contest" }>,
  nameOf: (id: string) => string,
  dealt: string,
): SkillCheckResult | null {
  const label = event.type === "contest" || event.type === "attack" ? event.label : (event.label ?? "");
  const save =
    event.type === "save" ? (definition.sheet.saves.find((one) => one.id === event.save)?.label ?? event.save) : "";
  const armor = event.type === "attack" && !event.pool ? rulesetDefenseLabel(definition) : undefined;
  const { rolls, modifier, total, pool, mode } = event.type === "contest" ? event.attacker : event;
  if (pool?.symbols || !rolls.length) return null;
  const { resolution, combat } = definition;
  const dice = combat?.attackRoll?.dice ?? (resolution.kind === "dice-sum" ? resolution.dice : undefined);
  const sides = resolution.kind === "dice-pool" ? resolution.die.sides : (dice?.sides ?? 20);
  const kept = event.type === "contest" ? total - modifier : event.kept;
  return {
    // ("Fireball: Dexterity check" for a saving throw)
    skill: [label, save && !/\bsav(?:e|es|ing)\b/iu.test(save) ? `${save} save` : save].filter(Boolean).join(": "),
    who: nameOf(event.actorId),
    ...(armor ? { dcLabel: armor.slice(0, 40) } : {}),
    dc:
      event.type === "attack"
        ? event.defense
        : event.type === "save"
          ? event.difficulty
          : (event.difficulty ?? event.escapeDc ?? event.defender.total),
    rolls,
    usedRoll: pool ? Math.max(0, total) : kept,
    modifier: pool ? 0 : total - kept,
    total,
    success:
      event.type === "attack"
        ? event.outcome !== "miss"
        : event.type === "save"
          ? event.success
          : event.winner === "actor",
    criticalSuccess: event.type === "attack" && event.outcome === "critical",
    criticalFailure: false,
    rollMode: mode === "advantage" || mode === "disadvantage" ? mode : "normal",
    resolution: pool ? "successes" : "sum",
    dice: `${pool ? rolls.length : (dice?.count ?? 1)}d${sides}`,
    ...(pool ? { threshold: pool.target } : {}),
    ...(dealt ? { damage: dealt } : {}),
  };
}

/** A throw of symbol dice in words: "2 Ability and 1 Proficiency", the same against it, and what was left. */
function symbolsOf(definition: RulesetDefinition, pool: Extract<RulesetCombatEvent, { type: "attack" }>["pool"]) {
  const { resolution } = definition;
  if (resolution.kind !== "symbol-pool" || !pool?.symbols) return null;
  const list = (items: ReadonlyArray<readonly [string | undefined, number | undefined]>) =>
    items.flatMap(([id, count]) => {
      const name = [...resolution.dice, ...resolution.symbols].find((one) => one.id === id)?.label;
      return name && count && count > 0 ? [`${count} ${name.replace(/\s*\([^)]*\)$/u, "")}`] : [];
    });
  const up = pool.upgrades ?? 0;
  return {
    dice: list([
      [resolution.pool.upgrade, up],
      [resolution.pool.die, pool.dice - up],
      [resolution.boost?.die, pool.boost],
    ]).join(" + "),
    against: list([
      [resolution.difficulty.die, pool.difficulty],
      [resolution.setback?.die, pool.setback],
    ]).join(" + "),
    left: list(resolution.symbols.map(({ id }) => [id, pool.symbols![id]] as const)).join(", "),
  };
}

const conditionsOf = (one: RulesetCombatant | undefined) => new Set((one?.tracked ?? []).map((held) => held.condition));

/** Everything a stretch of the fight changed, by whom it changed. */
function effects(
  definition: RulesetDefinition,
  before: RulesetEncounterState,
  after: RulesetEncounterState,
  events: readonly RulesetCombatEvent[],
  cards: ReadonlyMap<string, Card>,
  stopped?: (id: string, after: RulesetEncounterState) => boolean,
): Map<string, ToldEffect> {
  const nameOf = (id: string) => before.combatants.find((one) => one.id === id)?.name ?? id;
  const labels = new Map((definition.combat?.conditions ?? []).map((one) => [one.condition, one.condition]));
  for (const one of definition.sheet.live.conditions) labels.set(one.id, one.label);
  const found = new Map<string, ToldEffect>();
  for (const was of before.combatants) {
    const now = after.combatants.find((one) => one.id === was.id);
    if (!now) continue;
    const attacks = events.flatMap((event) => (event.type === "attack" && event.targetId === was.id ? [event] : []));
    const threw = events.flatMap((event) => (event.type === "save" && event.actorId === was.id ? [event] : []));
    const contests = events.flatMap((event) => (event.type === "contest" && event.targetId === was.id ? [event] : []));
    const hurts = events.flatMap((event) => (event.type === "damage" && event.targetId === was.id ? [event] : []));
    const heals = events.flatMap((event) => (event.type === "heal" && event.targetId === was.id ? [event] : []));
    const dealt = sum(hurts.map((event) => event.dealt));
    const { value: hadHealth, max: most } = rulesetCombatHealth(definition, definition.combat!, was);
    const rolled =
      sum(heals.map((event) => (event.blocked ? 0 : event.amount))) +
      sum(events.map((event) => (event.type === "regenerates" && event.actorId === was.id ? event.amount : 0)));
    // (no more than there was to heal: a Second Wind at full health was told as 15)
    const healed = Math.min(rolled, Math.max(0, most - hadHealth + dealt));
    const [had, has] = [conditionsOf(was), conditionsOf(now)];
    const on = [...has].filter((id) => !had.has(id) && labels.has(id));
    const off = [...had].filter((id) => !has.has(id) && labels.has(id));
    const hits = attacks.filter((event) => event.outcome !== "miss").length;
    // A hit that did no harm was turned aside: by a Shield, a parry.
    // (what it put on somebody by that very answer is no doing of the blow)
    const own = (id: string) => now.tracked.some((one) => one.condition === id && one.source === was.id);
    const turned = attacks.length === 1 && hits === 1 && !hurts.length && on.every(own);

    const kinds = [...new Set(hurts.flatMap((event) => event.pool?.kind ?? event.damageType ?? []))].join(" and ");
    const spent = events.flatMap((event) =>
      event.type === "symbol-spend" && event.targetId === was.id
        ? [
            {
              who: nameOf(event.actorId),
              count: event.cost * event.times,
              symbol:
                (definition.resolution.kind === "symbol-pool" &&
                  definition.resolution.symbols.find(({ id }) => id === event.symbol)?.label) ||
                event.symbol,
              what: event.label,
            },
          ]
        : [],
    );
    const card = cards.get(was.id);
    // Points that moved by themselves are told too: strain went up and down without a word.
    const points = card
      ? pointsMoved(definition, card, was, now).flatMap(({ key: pool, label, by }) => {
          const paid = sum(
            events.map((event) =>
              event.type === "spend" && event.actorId === was.id && event.pool === pool ? event.amount : 0,
            ),
          );
          return by + paid ? [{ label, by: by + paid }] : [];
        })
      : [];
    const buffer = card ? bufferGained(definition, card, was, now) : null;
    if (buffer) points.push({ label: `Temporary ${buffer.label}`, by: buffer.by });
    const down = events.some(
      (event) => (event.type === "down" || event.type === "defeated") && event.actorId === was.id,
    );
    // The save that may end it later is made against the number of the one that let it in.
    const againstOf = (entry: RulesetCombatant["tracked"][number] | undefined) => {
      const made = entry?.saveEnds && threw.find((event) => event.save === entry.saveEnds!.save);
      const name = made && definition.sheet.saves.find(({ id }) => id === made.save)?.label;
      return name ? ` (${quoted(name).replace(/[,;=()]/gu, " ")} ${made.difficulty})` : "";
    };
    // What a wound does to the spell somebody holds on to.
    const shaken = events.find(
      (event): event is Extract<RulesetCombatEvent, { type: "concentration" }> =>
        event.type === "concentration" &&
        event.actorId === was.id &&
        !!was.concentrating &&
        event.state !== "started" &&
        event.reason !== "replaced",
    );
    const said = [
      attacks.length === 1
        ? hits
          ? attacks[0]!.outcome === "critical"
            ? "critical hit"
            : turned
              ? "turned aside, no harm"
              : "hit"
          : "miss"
        : attacks.length
          ? `${hits} of ${attacks.length} hit`
          : "",
      ...contests.map((event) => (event.winner === "actor" ? "works" : "fails")),
      ...(attacks.length ? [] : threw.map((event) => (event.success ? "saves" : "fails to save"))),
      // (a hit of "0 lethal" was told as a bullet through the flank)
      dealt || (hurts.length && !hits)
        ? `${dealt}${kinds ? ` ${kinds}` : ""}`
        : hurts.length
          ? "but it leaves no wound at all"
          : "",
      healed ? `heals ${healed}` : "",
      ...spent.map(({ who, count, symbol, what }) => `${who} spends ${count} ${symbol} on "${what}"`),
      ...points.map(({ label, by }) => `${label} ${by > 0 ? "+" : ""}${by}`),
      ...on.map((id) => `now ${labels.get(id)}`),
      // (its own move of this reply is not made then, and the story told it all the same)
      !card && on.length && !down && stopped?.(was.id, after) ? "so it does nothing in this reply" : "",
      down ? "falls" : "",
      shaken ? (shaken.state === "kept" ? `keeps hold of ${shaken.label}` : `${shaken.label} is broken`) : "",
      steadied(definition, was, now) ? "now stable and no longer dying" : "",
    ].filter(Boolean);
    // What lasts no longer than this round is told, and never kept on the sheet. Help with somebody's next attack is
    // kept until the next reply: the attacks of this one are thrown already, and the help was for nothing.
    const brief = new Set(
      now.tracked.flatMap(({ condition, rounds, endsAfter }) =>
        rounds !== null && rounds <= 1 && !(card && endsAfter === "own-attack") ? [condition] : [],
      ),
    );
    // The party has had its turns when a foe strikes: what costs somebody their next turn, or lasts through it, is still
    // on them in the next reply. A daze and a fall are over with that turn.
    const clocks = new Map(
      now.tracked.flatMap((entry): Array<[string, number]> => {
        if (!card || had.has(entry.condition)) return [];
        const rule = definition.combat?.conditions?.find((one) => one.condition === entry.condition);
        const over = entry.condition === now.dazed?.condition || rule?.effects?.includes("half-move-to-stand");
        if (entry.rounds === null) return over && !entry.concentration ? [[entry.condition, 2]] : [];
        const byFoe = before.combatants.find((one) => one.id === entry.source)?.side === "enemy";
        const passes = entry.clockOf === "source" || !entry.clock;
        return byFoe && passes && entry.rounds <= PASSING ? [[entry.condition, entry.rounds + 1]] : [];
      }),
    );
    for (const id of clocks.keys()) brief.delete(id);
    const kept = on.filter((id) => !brief.has(id));
    const sheet = card ? sheetTags(definition, card, was, now, hurts, healed, kept, off, nameOf) : [];
    if (!said.length && !sheet.length) continue;
    const ends = now.tracked.flatMap((entry) =>
      kept.includes(entry.condition) &&
      (clocks.has(entry.condition) ||
        (entry.rounds === null ? entry.concentration || entry.saveEnds : entry.rounds <= PASSING))
        ? [
            passingText(
              labels.get(entry.condition)!,
              {
                ...entry,
                rounds: clocks.get(entry.condition) ?? entry.rounds,
              },
              againstOf(entry),
            ),
          ]
        : [],
    );
    const dealtText = hurts
      .map(
        (event) =>
          `${event.dealt}${(event.pool?.kind ?? event.damageType) ? ` ${event.pool?.kind ?? event.damageType}` : ""}${event.rolls.length && !event.pool ? ` (${event.rolls.join("+")}${event.flat ? `${event.flat > 0 ? "+" : ""}${event.flat}` : ""})` : ""}`,
      )
      .join(", ");
    found.set(was.id, {
      said: said.join(", "),
      // (some blows fell a lesser foe whatever its health: it stood on with 1 left)
      harm:
        down && !card
          ? Math.max(dealt - healed, rulesetCombatHealth(definition, definition.combat!, was).value)
          : dealt - healed,
      sheet,
      shown: {
        ...(attacks.length
          ? {
              rolls: attacks.map(({ total, defense, outcome, pool }) => ({
                total,
                against: defense,
                ...(pool ? { successes: true as const } : {}),
                ...(pool?.symbols ? { symbols: symbolsOf(definition, pool)! } : {}),
                result:
                  outcome === "miss"
                    ? ("miss" as const)
                    : outcome === "critical"
                      ? ("critical" as const)
                      : ("hit" as const),
              })),
            }
          : threw.length
            ? {
                rolls: threw.map(({ total, difficulty, success, pool }) => ({
                  total,
                  against: difficulty,
                  ...(pool ? { successes: true as const } : {}),
                  result: success ? ("saves" as const) : ("fails" as const),
                })),
              }
            : {}),
        ...(contests.length ? { works: contests.at(-1)!.winner === "actor" } : {}),
        ...(turned ? { turned: true as const } : {}),
        ...(hurts.length ? { harm: dealt } : {}),
        ...(hurts.length && kinds ? { kind: kinds } : {}),
        ...(healed ? { healed } : {}),
        ...(spent.length ? { spent } : {}),
        ...(shaken ? { [shaken.state === "kept" ? "holds" : "broke"]: shaken.label } : {}),
        ...(points.length ? { points } : {}),
        ...(on.length ? { now: on.map((id) => labels.get(id)!) } : {}),
        ...(down ? { falls: true as const } : {}),
      },
      ...(card && ends.length ? { passing: ends } : {}),
      ...(card && was.down && !now.defeated && (!now.down || now.stable) ? { saved: true as const } : {}),
      ...(on.length && !card
        ? {
            now: on.map((id) => {
              const entry = now.tracked.find(({ condition }) => condition === id);
              const does = definition.combat?.conditions?.find(({ condition }) => condition === id)?.effects;
              // (what says no end and has no save would be on it for the whole fight or for no turn at all)
              const endless = !!entry && entry.rounds === null && !entry.saveEnds && !does?.includes("cannot-act");
              return heldText(
                labels.get(id)!,
                endless ? { ...entry, rounds: entry.concentration ? HELD_ON : ENDLESS } : entry,
                now.dazed?.condition === id || !!does?.includes("half-move-to-stand"),
                againstOf(entry),
              );
            }),
            ...(stopped?.(was.id, after) ? { stops: true as const } : {}),
          }
        : {}),
      cards: [...contests, ...attacks, ...(attacks.length ? [] : threw)].flatMap((event, at, all) => {
        const one = cardOf(definition, event, nameOf, at === all.length - 1 ? dealtText.slice(0, 80) : "");
        return one ? [one] : [];
      }),
    });
  }
  return found;
}

/** A condition of a foe's with how long it lasts, as it is written down for the next reply. */
const heldText = (
  label: string,
  entry: RulesetCombatant["tracked"][number] | undefined,
  dazed = false,
  against?: string,
) =>
  // (a daze costs one turn, the one it takes in this reply, and who was knocked down stands up in it)
  `${quoted(label).replace(/[,;=]/gu, " ")}${dazed ? " for 1 rounds" : entry?.rounds ? ` for ${entry.rounds} rounds` : ""}${saveText(entry, against)}`;

/** The save that ends it: at every turn, or only once whoever has it is hurt. */
const saveText = (entry: RulesetCombatant["tracked"][number] | undefined, against = "") =>
  entry?.saveEnds ? ` with a save ${entry.saveEnds.at === "damaged" ? "when hurt" : "each round"}${against}` : "";
/** Such a save comes due with a wound, and waits for the next one once it is made. */
const saveDue = (item: string) => item.replace(" with a save when hurt", " with a save once hurt");
export const saveWaits = (item: string) => item.replace(" with a save once hurt", " with a save when hurt");

const HELD = /^(.+?)(?: for (\d+) rounds)?( with a save (each round|when hurt|once hurt)(?: \((.+) (\d+)\))?)?$/u;
/** That line read back. */
export function heldRead(item: string): {
  label: string;
  rounds?: number;
  saves: boolean;
  /** The save waits until whoever has it is hurt. */
  waits?: true;
  /** The save that ends it, by its name, and the number it is made against. */
  save?: { label: string; against: number };
} {
  const [, label = item, rounds, saves, when, save, against] = HELD.exec(item) ?? [];
  return {
    label,
    ...(rounds ? { rounds: Number(rounds) } : {}),
    saves: !!saves,
    ...(when === "when hurt" ? { waits: true as const } : {}),
    ...(save && against ? { save: { label: save, against: Number(against) } } : {}),
  };
}
/** What is written down of a fighter's means between two replies: losses it has stood, uses and points it has spent, and
 *  what has to recharge. A Game Master's reply starts the Engine's fight anew, and a foe spent its last Willpower again. */
const MEMORY = /^(stood|used|paid|waits|idle) (\S+)(?: (\d+))?$/u;
export function toldMemory(item: string): { what: string; id: string; count: number } | null {
  const [, what, id, count] = MEMORY.exec(item) ?? [];
  return what && id ? { what, id, count: Number(count ?? 1) } : null;
}

/** The same for one of the party, whose sheet holds it: how long it lasts, and whether their next attack ends it. An aim
 *  taken once stayed on for a whole fight. */
const ATTACK_ENDS = " or one attack";
const passingText = (label: string, entry: RulesetCombatant["tracked"][number], against = "") =>
  `${quoted(label).replace(/[,;=]/gu, " ")}${entry.rounds ? ` for ${entry.endsAfter === "own-attack" ? Math.max(2, entry.rounds) : entry.rounds} rounds` : ""}${saveText(entry, against)}${entry.endsAfter === "own-attack" ? ATTACK_ENDS : ""}`;
const passingLabel = (item: string) => heldRead(item.replace(ATTACK_ENDS, "")).label;

/** The line a round later, or nothing where its time is up. */
function heldLater(item: string): string[] {
  const { label, rounds } = heldRead(item);
  if (rounds === undefined) return [item];
  return rounds > 1 ? [item.replace(`${label} for ${rounds} rounds`, `${label} for ${rounds - 1} rounds`)] : [];
}

/** Somebody whose dying was stopped without a point of health: Spare the Dying, a healer's kit. */
const steadied = (definition: RulesetDefinition, was: RulesetCombatant, now: RulesetCombatant) =>
  definition.combat?.dying?.kind === "saves" && !!was.dying && !was.stable && !!now.stable && !now.defeated;

/** What each pool that is not their health holds, by its label. */
const poolsOf = (definition: RulesetDefinition, card: Card, one: RulesetCombatant) => {
  const health = definition.combat?.health;
  const { pools } = readRulesetLive(
    definition,
    card.build,
    one.sheet?.live as RulesetLiveState | undefined,
    card.items,
  );
  return new Map(
    pools.flatMap(({ key: pool, label, value, max }) =>
      health && "pool" in health && health.pool === pool ? [] : [[key(quoted(label)), { value, max }] as const],
    ),
  );
};

/** How far each pool that is not their health moved. */
function pointsMoved(definition: RulesetDefinition, card: Card, was: RulesetCombatant, now: RulesetCombatant) {
  const read = (one: RulesetCombatant) =>
    readRulesetLive(definition, card.build, one.sheet?.live as RulesetLiveState | undefined, card.items).pools;
  const health = definition.combat?.health;
  const old = read(was);
  return read(now).flatMap(({ key: pool, label, value }) => {
    const by = value - (old.find((one) => one.key === pool)?.value ?? value);
    return by && !(health && "pool" in health && health.pool === pool) ? [{ key: pool, label, by }] : [];
  });
}

/** The buffer their health got: temporary hit points, which stand on the sheet beside the rest. */
function bufferGained(definition: RulesetDefinition, card: Card, was: RulesetCombatant, now: RulesetCombatant) {
  const health = definition.combat?.health;
  const read = (one: RulesetCombatant) =>
    readRulesetLive(definition, card.build, one.sheet?.live as RulesetLiveState | undefined, card.items).pools.find(
      (pool) => !!health && "pool" in health && pool.key === health.pool,
    );
  const [old, next] = [read(was), read(now)];
  return next && next.temp > (old?.temp ?? 0)
    ? { label: next.label, by: next.temp - (old?.temp ?? 0), temp: next.temp }
    : null;
}

/** The commands that bring one party member's sheet to where the fight left them. */
function sheetTags(
  definition: RulesetDefinition,
  card: Card,
  was: RulesetCombatant,
  now: RulesetCombatant,
  hurts: ReadonlyArray<Extract<RulesetCombatEvent, { type: "damage" }>>,
  healed: number,
  on: readonly string[],
  off: readonly string[],
  nameOf: (id: string) => string,
): string[] {
  const who = `who="${quoted(card.name)}"`;
  const live = (one: RulesetCombatant) =>
    readRulesetLive(definition, card.build, one.sheet?.live as RulesetLiveState | undefined, card.items);
  const [old, next] = [live(was), live(now)];
  const health = definition.combat?.health;
  const pool = health && "pool" in health ? health.pool : undefined;
  const track = health && "track" in health ? health.track : undefined;
  const poolLabel = next.pools.find((one) => one.key === pool)?.label;
  const trackLabel = next.tracks.find((one) => one.id === track)?.label;
  const tags: string[] = [];
  const marked = (one: RulesetCombatant) =>
    (track && (one.sheet?.live as RulesetLiveState | undefined)?.wounds?.[track]?.marks) || [];
  /** What a wound is marked as: a blow with no kind of its own was refused by the sheet, and nobody was ever hurt. */
  const kindOf = (type: string | undefined, kinds: ReadonlyArray<{ id: string }>) => {
    const count = (one: RulesetCombatant, id: string) => marked(one).filter((mark) => mark === id).length;
    const more = kinds.filter(({ id }) => count(now, id) > count(was, id));
    const { byType, default: usual } = definition.combat?.damageKinds ?? {};
    return more.length === 1 ? more[0]!.id : ((type && byType?.[type]) ?? usual ?? kinds[0]?.id);
  };
  const kinds = definition.sheet.live.tracks.find((one) => one.id === track)?.kinds ?? [];
  for (const { sourceId, label, dealt, pool: counted, damageType } of hurts) {
    if (dealt <= 0) continue;
    const from = `from="${quoted(`${sourceId ? nameOf(sourceId) : "The fight"}: ${label ?? damageType ?? "a blow"}`)}"`;
    if (poolLabel) tags.push(`[sheet: ${who} op="damage" pool="${poolLabel}" amount="${dealt}" ${from}]`);
    else if (trackLabel) {
      const kind = counted?.kind ?? kindOf(damageType, kinds);
      tags.push(
        kind
          ? `[sheet: ${who} op="damage" track="${trackLabel}" kind="${quoted(kind)}" amount="${dealt}" ${from}]`
          : `[sheet: ${who} op="track" track="${trackLabel}" by="+${dealt}"]`,
      );
    }
  }
  if (healed && poolLabel) tags.push(`[sheet: ${who} op="restore" pool="${poolLabel}" amount="${healed}"]`);
  else if (healed && track) {
    for (const kind of new Set(marked(was))) {
      const less =
        marked(was).filter((mark) => mark === kind).length - marked(now).filter((mark) => mark === kind).length;
      if (kind && less > 0)
        tags.push(`[sheet: ${who} op="damage" track="${trackLabel}" kind="${kind}" amount="${-less}"]`);
    }
  }
  const buffer = bufferGained(definition, card, was, now);
  if (buffer) tags.push(`[sheet: ${who} op="temp" pool="${quoted(buffer.label)}" amount="${buffer.temp}"]`);
  for (const one of next.pools) {
    if (one.key === pool) continue;
    const less = (old.pools.find((each) => each.key === one.key)?.value ?? one.value) - one.value;
    if (less)
      tags.push(
        `[sheet: ${who} op="${less > 0 ? "spend" : "restore"}" pool="${quoted(one.label)}" amount="${Math.abs(less)}"]`,
      );
  }
  for (const one of next.tracks) {
    if (one.id === track || one.wound) continue;
    if (old.tracks.find((each) => each.id === one.id)?.value !== one.value)
      tags.push(`[sheet: ${who} op="track" track="${quoted(one.label)}" to="${one.value}"]`);
  }
  for (const one of next.text) {
    const said = old.text.find((each) => each.id === one.id)?.value ?? "";
    if (said !== one.value)
      tags.push(`[sheet: ${who} op="note" field="${quoted(one.label)}" value="${quoted(one.value)}"]`);
  }
  const listed = new Map(definition.sheet.live.conditions.map((one) => [one.id, one.label]));
  // Whoever is brought back up is no longer what being down made them, which stands on the sheet and on no clock.
  const lay = definition.combat?.dying?.condition;
  const lying = (was.sheet?.live as RulesetLiveState | undefined)?.conditions ?? [];
  if (lay && was.down && !now.down && lying.includes(lay) && !off.includes(lay)) off = [...off, lay];
  for (const [ids, state] of [
    [on, "on"],
    [off, "off"],
  ] as const)
    for (const id of ids)
      if (listed.has(id))
        tags.push(`[sheet: ${who} op="condition" condition="${quoted(listed.get(id)!)}" state="${state}"]`);
  // The full count of saves is what makes a sheet stable, and it clears both counts.
  const dying = definition.combat?.dying;
  const saves =
    dying?.kind === "saves" && steadied(definition, was, now)
      ? next.tracks.find((one) => one.id === dying.successes)
      : undefined;
  if (saves) tags.push(`[sheet: ${who} op="track" track="${quoted(saves.label)}" to="${saves.max}"]`);
  return tags;
}

/** What an action that only takes its user elsewhere costs them, with the words and the commands of it. Null where they
 *  cannot pay. */
function goesAtOnce(
  definition: RulesetDefinition,
  card: Card,
  one: RulesetCombatant,
  own: RulesetCombatant["actions"][number],
) {
  const plan = one.sheet && planRulesetCombatCost(definition, one, own);
  if (!plan) return null;
  const after = plan.live ? { ...one, sheet: { ...one.sheet!, live: plan.live } } : one;
  return {
    cost: costText(plan.cost),
    sheet: sheetTags(definition, card, one, after, [], 0, [], [], () => one.name),
  };
}

const costText = (cost: RulesetCombatOption["cost"]) =>
  [cost ?? []]
    .flat()
    .map((one) => `${one.amount} ${one.unit ?? one.label}`)
    .join(", ");

const DODGE = "standard:dodge";

/** The fight with some conditions off one of its fighters. */
function withoutConditions(
  definition: RulesetDefinition,
  encounter: RulesetEncounterState,
  who: string,
  conditions: readonly string[],
): RulesetEncounterState {
  return {
    ...encounter,
    combatants: encounter.combatants.map((one) => {
      if (one.id !== who) return one;
      const tracked = one.tracked.filter(({ condition }) => !conditions.includes(condition));
      if (!one.sheet) return { ...one, tracked };
      const { build, items } = one.sheet;
      let live = one.sheet.live;
      for (const condition of conditions) {
        const off = applyRulesetSheetOp(
          definition,
          build,
          live,
          { op: "condition", condition, active: false },
          undefined,
          items,
        );
        if (off.ok) live = off.live;
      }
      return { ...one, tracked, sheet: { ...one.sheet, live } };
    }),
  };
}

/** The fight with one of the party at full health, where a pool on their sheet counts it. */
function withFullHealth(
  definition: RulesetDefinition,
  encounter: RulesetEncounterState,
  who: string,
): RulesetEncounterState | null {
  const health = definition.combat?.health;
  const one = encounter.combatants.find(({ id }) => id === who);
  if (!one?.sheet || !health || !("pool" in health)) return null;
  const { value, max } = rulesetCombatHealth(definition, definition.combat!, one);
  const { build, live, items } = one.sheet;
  const op = { op: "restore" as const, pool: health.pool, amount: max - value };
  const full = max > value ? applyRulesetSheetOp(definition, build, live, op, undefined, items) : null;
  if (!full?.ok) return null;
  return {
    ...encounter,
    combatants: encounter.combatants.map((each) =>
      each === one ? { ...one, sheet: { ...one.sheet!, live: full.live } } : each,
    ),
  };
}

/** Whether an option is something the party does to somebody, which the list throws. */
const tellable = (option: RulesetCombatOption) =>
  // ("block" is an action off a creature's stat block; dodging is told for what it does to the foes' attacks)
  (option.id === DODGE ||
    option.kind === "attack" ||
    option.kind === "ability" ||
    option.kind === "block" ||
    option.kind === "contest") &&
  !option.futile;

/** What the player asks for each of the party: the sentences that name them, and for the player's own character those that
 *  name nobody. */
export function askedOfEach(
  asked: string,
  party: ReadonlyArray<{ id: string; name: string }>,
  player: string | undefined,
): Map<string, string> {
  const sentences = asked.split(/[.!?;\n]+/u);
  const others = (sentence: string) => {
    const said = key(sentence).split(/[^\p{L}\p{N}]+/u);
    return party.filter((one) => {
      // (O'Brien and Jean-Luc are read as the sentence is)
      const parts = key(one.name)
        .split(" ")[0]!
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);
      return parts.join("").length > 1 && parts.every((part) => said.includes(part));
    });
  };
  // "Edwin strikes. If a blow comes, he dodges": the friend the sentence before named, not the player's character.
  const carried = sentences.map((sentence, at) => {
    if (others(sentence).length || !/\b(?:he|she|they)\b/iu.test(sentence) || /\b(?:I|my|me)\b/u.test(sentence))
      return "";
    const before = sentences
      .slice(0, at)
      .filter((one) => others(one).length)
      .at(-1);
    const named = before ? others(before) : [];
    return named.length === 1 ? named[0]!.id : "";
  });
  return new Map(
    party.map(({ id }) => {
      const of = sentences.filter((sentence, at) => {
        if (carried[at]) return carried[at] === id;
        const named = others(sentence);
        return named.length
          ? named.some((one) => one.id === id) || (id === player && /\b(?:I|my|me)\b/u.test(sentence))
          : id === player;
      });
      return [id, key(of.join(" "))] as const;
    }),
  );
}

/** Whether the player's words ask for something by its name: every longer word of it, or (unless `whole`) most of several. */
export function askedFor(asked: string, label: string, whole = false): boolean {
  const said = asked.split(/[^\p{L}\p{N}]+/u);
  const every = label
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const several = every.filter((word) => word.length > 3);
  // ("knock it prone" is no "Knock out": of a name with one longer word the shorter ones count as well)
  const long =
    several.length === 1
      ? every.filter((word) => !/^(?:a|an|the|of|to|at|in|on|by|for|or|and|with)$/u.test(word))
      : several;
  // (a short name counts whole, and a verb in any of its forms: "aims", "aiming")
  const all = long.length ? long : every;
  const forms = (word: string) => [word, word.replace(/s$/u, ""), `${word}s`, `${word}es`, `${word}ed`, `${word}ing`];
  const heard = all.filter((word) => forms(word).some((form) => said.includes(form))).length;
  return heard > 0 && (heard === all.length || (!whole && several.length > 1 && heard > 1 && heard * 2 >= all.length));
}

/** What is listed first where a sheet has more than fits: blows, then what is aimed at foes, at friends, at oneself. */
const listedAt = ({ kind, targets: { side } }: RulesetCombatOption) =>
  kind === "attack"
    ? 0
    : kind === "standard"
      ? 2
      : side === "self"
        ? 4
        : kind === "contest"
          ? 3
          : side === "ally"
            ? 2
            : 1;

/** The round thrown: what the party's actions would do, and what the foes do. */
export async function throwToldRound(input: {
  definition: RulesetDefinition;
  state: CombatDirectorState;
  encounter: RulesetEncounterState;
  cards: ReadonlyMap<string, Card>;
  /** The player's own character, by id. */
  player?: string;
  /** Each foe's health as the story has counted it, and what still holds it, by id. */
  counted?: ReadonlyMap<string, { value: number; max: number; held: string[]; memory?: string[] }>;
  /** How many of the foes' side are out of the fight already. */
  fallen?: number;
  /** What this fight has put on the party that ends with it, by name. */
  passing?: ReadonlyMap<string, string[]>;
  shaken?: ToldShaken[];
  /** What the player just wrote: actions it names come first. */
  asked?: string;
  seed: string;
}): Promise<ToldRound> {
  const { definition, state, cards, player, seed } = input;
  // What somebody holds on to from an earlier reply can be shaken by a wound, and what takes hold only as its victims'
  // turns start takes hold at once, where nobody stands on a board.
  const holding = definition.combat?.concentration?.text;
  const note = definition.sheet.live.text?.find(({ id }) => id === holding)?.label;
  const over: NonNullable<ToldRound["over"]> = [];
  const passing = new Map(input.passing);
  /** Whether what they hold on to held somebody who has saved free of it, and holds nobody else. */
  const spentOn = (action: RulesetCombatant["actions"][number]) => {
    const on = (action.applies ?? []).flatMap(({ condition }) =>
      definition.sheet.live.conditions.flatMap((entry) =>
        entry.id === condition ? [quoted(entry.label).replace(/[,;=]/gu, " ")] : [],
      ),
    );
    const stays = [
      ...[...(input.counted?.values() ?? [])].flatMap((foe) => foe.held),
      ...[...(input.passing?.values() ?? [])].flat(),
    ].some((item) => !toldMemory(item) && on.includes(heldRead(item).label));
    return !stays && !!input.shaken?.some(({ free, label }) => free && on.includes(label));
  };
  const base: RulesetEncounterState = {
    ...input.encounter,
    combatants: input.encounter.combatants.map((one) => {
      if (!input.cards.has(one.id)) return one;
      const actions = one.actions.map((action) =>
        action.zone && !action.zone.atCast ? { ...action, zone: { ...action.zone, atCast: true } } : action,
      );
      const held = note && input.passing?.get(one.name)?.find((item) => item.startsWith(`${note}: `));
      const label = held && held.slice(note.length + 2);
      const action = label && actions.find((own) => quoted(own.label).replace(/[,;=]/gu, " ") === label);
      if (note && action && spentOn(action)) {
        over.push({ name: one.name, note });
        passing.set(
          one.name,
          passing.get(one.name)!.filter((item) => item !== held),
        );
        return { ...one, actions, concentrating: null };
      }
      return action && !one.concentrating
        ? { ...one, actions, concentrating: { actionId: action.id, label: action.label } }
        : { ...one, actions };
    }),
  };
  const rollerOf = (what: string) => {
    const random = marinaraRandom(`${seed}:${what}`);
    return (sides: number) => 1 + Math.floor(random() * sides);
  };
  const turnOf = (encounter: RulesetEncounterState, id: string) => ({
    ...encounter,
    turn: Math.max(0, encounter.order.indexOf(id)),
  });
  const play = (from: RulesetEncounterState, choice: RulesetCombatChoice, what: string, mute = false) => {
    const roller = rollerOf(what);
    const step = applyRulesetCombatChoice(definition, rulesetKeptMoment(definition, from), choice, roller);
    if (step.events.some((event) => event.type === "refused")) return null;
    const rest = answered(definition, state, step.state, roller, player, mute);
    return { encounter: rest.encounter, events: [...step.events, ...rest.events], answers: rest.answers };
  };
  const foes = base.combatants.filter((one) => one.side === "enemy" && rulesetCombatStanding(one));
  const stopped = (id: string, after: RulesetEncounterState) =>
    !rulesetCombatOptions(definition, turnOf(after, id), id).some(tellable);
  const asked = key(input.asked ?? "");
  const spokenOf = askedOfEach(
    input.asked ?? "",
    base.combatants.filter(({ id }) => cards.has(id)),
    player,
  );
  const party: ToldRound["party"] = [];
  // Where a turn has several actions, whoever attacks again does it after the attack before.
  const main = definition.combat?.economy?.budgets[0];
  const turns = main?.per === "turn" ? Math.max(1, main.count) : 1;
  /** What the party can do that changes how a foe's move on one of them comes out. */
  const guards: Array<{
    by: string;
    said: string;
    member: string;
    tracked: RulesetCombatant["tracked"];
    dodging: boolean;
  }> = [];
  /** Somebody who lies at no health as the first friend's healing leaves them, or nothing where nobody has any. */
  const raisedBy = async (one: RulesetCombatant) => {
    if (!one.down || one.defeated) return null;
    for (const friend of base.combatants) {
      if (!cards.has(friend.id) || !rulesetCombatStanding(friend) || friend.down) continue;
      const from = turnOf(base, friend.id);
      for (const option of rulesetCombatOptions(definition, from, friend.id)) {
        const own = friend.actions.find(({ id }) => id === option.id);
        if (!own?.heal || option.targets.side !== "ally" || !tellable(option)) continue;
        await new Promise((resolve) => setImmediate(resolve));
        if (!rulesetOptionTargets(definition, from, friend.id, option).includes(one.id)) continue;
        const choice = { actorId: friend.id, optionId: option.id, targetIds: [one.id] };
        const up = play(from, choice, `${friend.id}:raises:${one.id}`)?.encounter.combatants.find(
          ({ id }) => id === one.id,
        );
        if (up && !up.down && rulesetCombatStanding(up)) return up;
      }
    }
    return null;
  };
  for (const lying of base.combatants.filter(({ id }) => cards.has(id))) {
    {
      const up = await raisedBy(lying);
      const one = up ?? lying;
      const down = !rulesetCombatStanding(one) || one.down;
      const before = turnOf(
        up ? { ...base, combatants: base.combatants.map((each) => (each.id === up.id ? up : each)) } : base,
        one.id,
      );
      const seen = new Set<string>();
      // What brings a dying friend back is never cut from a long list.
      const dying = base.combatants.some((other) => cards.has(other.id) && other.down && !other.stable);
      const saves = new Set(
        one.actions.flatMap((own) =>
          dying && (own.stabilizes || own.heal || own.contest?.targetDying) ? [own.id] : [],
        ),
      );
      const giving = (id: string) => !!one.actions.find((action) => action.id === id)?.gives;
      // What is on them for longer still is not paid for again.
      const onNow = (option: { id: string; kind: string; targets: { side: string } }) => {
        const own = one.actions.find(({ id }) => id === option.id);
        return (
          option.targets.side === "self" &&
          option.kind !== "attack" &&
          !!own?.applies?.length &&
          !own.heal &&
          !giving(option.id) &&
          own.applies.every(({ condition }) => {
            const holder = before.combatants.find(({ id }) => id === one.id) ?? one;
            const name = quoted(definition.sheet.live.conditions.find(({ id }) => id === condition)?.label ?? "");
            const item = (input.passing?.get(one.name) ?? []).find((on) => name && passingLabel(on) === name);
            const on = holder.tracked.find((entry) => entry.condition === condition);
            // (what it says there outlasts what the fight was set up with)
            return item
              ? !/ for 1 round/u.test(item) && !item.endsWith(ATTACK_ENDS)
              : !!on && (on.rounds === null || on.rounds > 1);
          })
        );
      };
      // What the player says they get ready with, and can still act after, counts in what they do next: the war form was
      // paid for and the claws rolled without it.
      const ready: RulesetCombatOption[] = [];
      let from = before;
      const wanted = spokenOf.get(one.id) ?? "";
      // "I spend Willpower" means the first thing it is spent on, where nothing of that name is asked for in full.
      const spendings = wanted
        ? rulesetCombatOptions(definition, before, one.id).filter(
            ({ label, targets, cost }) => cost && targets.side === "self" && label.includes(": "),
          )
        : [];
      const briefly = spendings.some(({ label }) => askedFor(wanted, label))
        ? undefined
        : spendings.find(({ label }) => askedFor(wanted, label.split(": ")[0]!))?.id;
      if (!down && wanted)
        for (const option of rulesetCombatOptions(definition, before, one.id)) {
          if (ready.length > 2) break;
          const names = [option.label, ...(briefly === option.id ? [option.label.split(": ")[0]!] : [])];
          if (!tellable(option) || option.id === DODGE || option.kind === "attack" || giving(option.id)) continue;
          if (onNow(option)) continue;
          if (option.targets.side !== "self" || !names.some((name) => askedFor(wanted, name))) continue;
          const targetIds = option.targets.count ? [one.id] : [];
          const done = play(from, { actorId: one.id, optionId: option.id, targetIds }, `${one.id}:${option.id}:0`);
          const next = done && turnOf(done.encounter, one.id);
          if (!next || !rulesetCombatOptions(definition, next, one.id).some(({ kind }) => kind === "attack")) continue;
          ready.push(option);
          from = next;
        }
      const isReady = (option: RulesetCombatOption) => ready.some(({ id }) => id === option.id);
      const options = down
        ? []
        : [...ready, ...rulesetCombatOptions(definition, from, one.id).filter((option) => !isReady(option))]
            .map((option) => (option.id === DODGE ? { ...option, label: "Dodge" } : option))
            .filter(
              (option) =>
                tellable(option) && !onNow(option) && !seen.has(key(option.label)) && !!seen.add(key(option.label)),
            )
            .map((option) => ({
              option,
              first: asked.includes(key(option.label)) ? -1 : saves.has(option.id) ? 0 : listedAt(option),
            }))
            .sort((a, b) => a.first - b.first)
            .map(({ option }) => option);
      // The rest of what the player asks, without what they get ready with: "Razor Claws and claw it" asks for both.
      const rest = ready.reduce((text, { label }) => text.replace(key(label), " "), wanted);
      const bare = (label: string) => label.replace(/\s*\([^)]*\)/gu, "");
      const wants = (label: string) => !!rest && (askedFor(rest, label) || askedFor(rest, bare(label)));
      const namedFoes = foes.filter(({ name }) => {
        const at = rest.indexOf(key(name));
        return at >= 0 && !/^\d/u.test(rest.slice(at + name.length));
      });
      const health = rulesetCombatHealth(definition, definition.combat!, one);
      const unhurt = health.value >= health.max;
      const cannot = down
        ? []
        : one.actions.flatMap((own) => {
            // (what answers a blow waits for one: a Shield asked for in advance was called impossible, and so was the
            // "End Fire Shield" nobody spoke of)
            if (seen.has(key(own.label)) || options.some(({ id }) => id === own.id) || !askedFor(rest, own.label, true))
              return [];
            if ((own.teleport || own.reaction) && goesAtOnce(definition, cards.get(one.id)!, one, own)) return [];
            const on = onNow({ id: own.id, kind: "ability", targets: own.targets });
            return [
              `${own.label} (${on ? "it works already and goes on, at no cost" : own.heal && own.targets.side === "self" && unhurt ? "they are not hurt" : "they lack what it takes"})`,
            ];
          });
      const actions: ToldAction[] = [];
      // To be somewhere else at once needs no board: it is paid for and told.
      for (const own of down ? [] : one.actions) {
        if (!own.teleport || options.some(({ id }) => id === own.id) || !askedFor(rest, own.label)) continue;
        const paid = goesAtOnce(definition, cards.get(one.id)!, one, own);
        if (!paid) continue;
        const at = new Map([[one.id, { said: "is at once where they mean to be", harm: 0, sheet: [], cards: [] }]]);
        actions.push({
          label: own.label,
          side: "self",
          most: 1,
          strikes: 1,
          asked: true,
          ...(own.budget && own.budget !== "action" ? { bonus: true as const } : {}),
          ...(own.budget === "action" || own.budget === main?.id ? { main: true as const } : {}),
          cost: paid.cost,
          throws: [{ at, own: paid.sheet }],
        });
      }
      const gives = giving;
      // Every attack of the action, and of the one more that something they have gives them.
      const again = options.some((option) => gives(option.id)) ? 2 : 1;
      for (const option of options) {
        // (other requests are served in between)
        await new Promise((resolve) => setImmediate(resolve));
        if (actions.length >= ACTIONS) break;
        const thrown = (): ToldAction[] => {
          const origin = isReady(option) ? before : from;
          const own = (origin.combatants.find(({ id }) => id === one.id) ?? one).actions.find(
            (action) => action.id === option.id,
          );
          // Nobody shoots more than they carry.
          const ammunition = shotOf(own, cards.get(one.id)!.items);
          const { held = Infinity, per = 1 } = ammunition.shoots ?? {};
          const shots = Math.max(1, Math.floor(held / Math.max(1, per)));
          const strikes = option.kind === "attack" ? Math.min(shots, Math.max(1, own?.strikes ?? 1)) : 1;
          // (nothing thrown is read in the memo: healing a friend read the health from before it)
          const may = withRulesetPlanMemo(() => rulesetOptionTargets(definition, origin, one.id, option));
          const enemies = may.filter((id) => foes.some((foe) => foe.id === id));
          const friends = may.filter((id) => cards.has(id));
          const side = option.targets.side === "ally" ? "friend" : option.targets.side === "self" ? "self" : "foe";
          const aims = side === "self" ? [one.id] : side === "friend" ? friends : enemies;
          // What the player asks for at somebody it does nothing to is said: a Hold Person on an ogre was dropped
          // without a word.
          const barred = namedFoes.filter(({ id }) => !enemies.includes(id));
          if (side === "foe" && barred.length && barred.length === namedFoes.length && wants(option.label)) {
            const reason = `${option.label} at ${barred.map(({ name }) => name).join(", ")} (it does nothing to them)`;
            if (!cannot.includes(reason)) cannot.push(reason);
            return [];
          }
          if (!aims.length) return [];
          const count = option.targets.count;
          const repeat = !!(option.targets as { repeat?: boolean }).repeat;
          // An area catches them all with one throw of its dice; anything else is thrown at each of them alike.
          const area = count > 1 && !repeat;
          const groups =
            side === "self" && count === 0
              ? [[]]
              : area
                ? [aims.slice(0, count)]
                : aims.map((id) => (repeat ? Array.from({ length: count }, () => id) : [id]));
          const throws: ToldThrow[] = [];
          const price = option.budget === main?.id ? (option.price ?? 1) : 1;
          const several = turns > 1 && option.kind === "attack";
          const uses =
            option.kind !== "attack"
              ? 1
              : several
                ? Math.min(FOE_ACTS, Math.floor(turns / price))
                : strikes > 1
                  ? Math.min(ATTACKS, strikes * again)
                  : again;
          let start = origin;
          // What helps with one attack helps the first: a point of Willpower counted in both.
          const holder = origin.combatants.find(({ id }) => id === one.id) ?? one;
          const once = [
            ...holder.tracked.flatMap(({ condition, endsAfter }) => (endsAfter === "own-attack" ? [condition] : [])),
            ...(input.passing?.get(one.name) ?? []).flatMap((item) => {
              const label = item.endsWith(ATTACK_ENDS) && passingLabel(item);
              return definition.sheet.live.conditions.flatMap((entry) =>
                label && quoted(entry.label).replace(/[,;=]/gu, " ") === label ? [entry.id] : [],
              );
            }),
          ];
          let limited = false;
          for (let nth = 0; nth < Math.min(uses, shots); nth++) {
            let last: RulesetEncounterState | undefined;
            const at = new Map<string, ToldEffect>();
            let cost: string[] = [];
            let gains: ToldThrow["gains"];
            let selfSaid = "";
            const costs = new Map<string, string[]>();
            for (const targetIds of groups) {
              const what = `${one.id}:${option.id}:${nth}${area || option.kind === "attack" ? "" : `:${targetIds[0]}`}`;
              try {
                const done = play(start, { actorId: one.id, optionId: option.id, targetIds }, what);
                if (!done) continue;
                last ??= done.encounter;
                const left = done.encounter.combatants.find(({ id }) => id === one.id)?.uses[option.id];
                limited ||= left !== undefined && left < (one.uses[option.id] ?? left);
                const did = effects(definition, start, done.encounter, done.events, cards, stopped);
                if (side !== "foe")
                  for (const other of done.encounter.combatants.filter(({ id }) => cards.has(id))) {
                    const was = origin.combatants.find(({ id }) => id === other.id)!;
                    const dodging = !!other.flags.dodging && !was.flags.dodging;
                    const had = conditionsOf(was);
                    const tracked = other.tracked.filter(({ condition }) => !had.has(condition));
                    if (!dodging && !tracked.length) continue;
                    const by = `${one.id}:${option.label}@${other.id}`;
                    if (!guards.some((guard) => guard.by === by))
                      guards.push({
                        by,
                        said: `${one.name} does ${option.label}${other.id === one.id ? "" : ` for ${other.name}`}`,
                        member: other.id,
                        tracked,
                        dodging,
                      });
                    if (dodging && !did.get(other.id)?.said)
                      at.set(other.id, {
                        ...(did.get(other.id) ?? {}),
                        said: "harder to hit until their next turn",
                        harm: 0,
                        sheet: [],
                        cards: [],
                      });
                  }
                // (a healing that closes no wound was told as one)
                if (side === "friend" && own?.heal)
                  for (const id of targetIds)
                    if (!did.has(id))
                      at.set(id, {
                        said: "heals nothing",
                        harm: 0,
                        sheet: [],
                        cards: [],
                        shown: { note: "noHealing" },
                      });
                if (own?.heal)
                  for (const [id, effect] of did) {
                    const whose = origin.combatants.find((each) => each.id === id);
                    if (!whose || !cards.has(id) || !effect.shown?.healed) continue;
                    const { max } = rulesetCombatHealth(definition, definition.combat!, whose);
                    effect.most = own.sharesHeal === "half" ? Math.floor(max / 2) : max;
                  }
                for (const [id, effect] of did) if (id !== one.id && targetIds.includes(id)) at.set(id, effect);
                const self = did.get(one.id);
                // (what somebody does to themselves names no target)
                const mine = targetIds.includes(one.id) || (side === "self" && !targetIds.length);
                const closes = !!self?.shown?.healed || !!self?.shown?.now?.length;
                if (side !== "foe" && own?.heal && mine && !closes) {
                  cost = self?.sheet ?? [];
                  at.set(one.id, {
                    said: "heals nothing",
                    harm: 0,
                    sheet: [],
                    cards: [],
                    shown: { note: "noHealing" },
                  });
                } else if (self && mine) {
                  const spent = self.sheet.filter((tag) => /op="(?:spend|note)"/u.test(tag));
                  at.set(one.id, {
                    ...self,
                    said: self.said || at.get(one.id)?.said || "",
                    sheet: self.sheet.filter((tag) => !spent.includes(tag)),
                  });
                  cost = spent;
                } else if (self) {
                  cost = self.sheet;
                  // (a Despair that opened the attacker to attack was on the sheet with no word of it)
                  const { points, now } = self.shown ?? {};
                  if (points || now?.length) {
                    gains = {
                      ...(points ? { points } : {}),
                      ...(now?.length ? { now } : {}),
                    };
                    selfSaid = self.said;
                  }
                }
                if (self && targetIds[0]) costs.set(targetIds[0], cost);
              } catch (error) {
                logger.debug(error, "[game/narrated] A party member's action could not be thrown");
              }
            }
            const me = (from: RulesetEncounterState | undefined) => from?.combatants.find(({ id }) => id === one.id);
            const item = itemSpent(own, me(start), me(last));
            if (nth === 0 && once.length && !several && option.kind === "attack")
              start = withoutConditions(definition, origin, one.id, once);
            if (at.size || cost.length)
              throws.push({
                at,
                own: cost,
                ...(new Set([...costs.values()].map((tags) => tags.join())).size > 1 ? { ownAt: costs } : {}),
                ...(gains ? { gains } : {}),
                ...(selfSaid ? { self: selfSaid } : {}),
                ...(item ? { item } : {}),
              });
            const after = several && last?.combatants.find(({ id }) => id === one.id);
            if (after)
              start = {
                ...base,
                turn: origin.turn,
                combatants: base.combatants.map((each) => (each.id === one.id ? after : each)),
              };
          }
          if (!throws.length) return [];
          return [
            {
              label: option.label,
              side,
              most: repeat ? 1 : Math.max(1, count),
              ...(option.budget && option.budget !== "action" ? { bonus: true as const } : {}),
              strikes,
              // (what a sheet counts is spent there)
              ...(limited && !throws.some(({ own }) => own.some((tag) => /op="(?:spend|use)"/u.test(tag)))
                ? { limited: option.id }
                : {}),
              ...(price > 1 ? { price } : {}),
              ...(wanted && !isReady(option) && wants(option.label)
                ? { asked: true as const, ...(namedFoes.length === 1 ? { askedAt: namedFoes[0]!.name } : {}) }
                : {}),
              ...(definition.combat?.contests?.some(({ id, strike }) => `contest:${id}` === option.id && strike)
                ? { strike: true as const }
                : {}),
              ...(option.budget === "action" || option.budget === main?.id ? { main: true as const } : {}),
              ...(option.kind === "attack" ? { attack: true as const } : {}),
              ...(gives(option.id) ? { more: true as const } : {}),
              ...ammunition,
              cost: costText(option.cost),
              throws,
            },
          ];
        };
        actions.push(...thrown());
      }
      const counted = ready.filter(({ label }) => actions.some((action) => action.label === label));
      party.push({
        id: one.id,
        name: one.name,
        down,
        actions,
        health: rulesetCombatHealth(definition, definition.combat!, one).value,
        pools: poolsOf(definition, cards.get(one.id)!, one),
        ...(up ? { raised: true as const } : {}),
        ...(counted.length ? { ready: counted.map(({ label }) => label) } : {}),
        ...(cannot.length ? { cannot } : {}),
        ...(note && one.concentrating
          ? {
              holds: {
                note,
                conditions: (one.actions.find(({ id }) => id === one.concentrating!.actionId)?.applies ?? []).flatMap(
                  ({ condition }) =>
                    definition.sheet.live.conditions.flatMap((entry) =>
                      entry.id === condition ? [quoted(entry.label).replace(/[,;=]/gu, " ")] : [],
                    ),
                ),
              },
            }
          : {}),
      });
    }
  }

  // The foes act one after another, each seeing what the ones before it did.
  let running = base;
  let wrestled = false;
  /** The start of somebody's turn, as the fight's own rules have it: who lies dying, whose nerve breaks. */
  const beginning = (from: RulesetEncounterState, id: string) => {
    const before = from.combatants.find((one) => one.id !== id && rulesetCombatStanding(one) && !one.down);
    try {
      return before
        ? play(
            { ...from, order: [before.id, id], turn: 0 },
            { actorId: before.id, optionId: "end-turn", targetIds: [] },
            `${id}:begins`,
          )
        : null;
    } catch (error) {
      logger.debug(error, "[game/narrated] The start of a turn could not be thrown");
      return null;
    }
  };
  /** Whether a foe loses heart over how many of its side are gone. */
  const nerve = (foe: RulesetCombatant, stood: readonly string[]) => {
    if (!definition.combat?.morale || !input.fallen) return null;
    const gone = Array.from({ length: input.fallen }, (_, at) => ({
      ...foe,
      id: `gone${at}`,
      down: true,
      defeated: true as const,
      leader: undefined,
    }));
    const done = beginning(
      {
        ...base,
        combatants: [
          ...base.combatants.map((one) =>
            one.id === foe.id
              ? { ...one, hasActed: true as const, moraleChecked: [...stood] as RulesetCombatant["moraleChecked"] }
              : one,
          ),
          ...gone,
        ],
      },
      foe.id,
    );
    const came = done?.events.flatMap((event) => (event.type === "morale" && event.actorId === foe.id ? [event] : []));
    if (!came?.length) return null;
    const last = came.at(-1)!;
    return {
      breaks: last.outcome === "held" ? null : last.outcome === "surrender" ? "gives up" : "runs",
      rolled: last.roll !== undefined && last.score !== undefined ? `rolled ${last.roll} against ${last.score}` : "",
      stood: done!.encounter.combatants.find((one) => one.id === foe.id)?.moraleChecked ?? [],
    };
  };
  // Nobody is beset by more than their share: with no places to stand in, four orcs all reached past the fighter for the
  // wizard behind.
  const facing = base.combatants.filter((one) => one.side === "party" && !one.down && !one.defeated).length;
  const share = Math.max(2, Math.ceil(foes.length / Math.max(1, facing)));
  const beset = new Map<string, Set<string>>();
  const crowded = (foe: string, targets: readonly string[] | undefined) => {
    const by = targets?.length === 1 ? beset.get(targets[0]!) : undefined;
    return !!by && !by.has(foe) && by.size >= share;
  };
  /** Whose answers are used up, by what the party does first in this reply. */
  const answeredWith = new Map<string, Set<string>>();
  const does = foes.map((foe) => {
    const said: string[] = [];
    const wrote: ToldRound["foes"][number]["effects"] = [];
    const own = input.counted?.get(foe.id) ?? {
      ...rulesetCombatHealth(definition, definition.combat!, foe),
      held: [] as string[],
    };
    const known = (own.memory ?? []).flatMap((item) => toldMemory(item) ?? []);
    const before = known.flatMap(({ what, id }) => (what === "stood" ? [id] : []));
    const heart = nerve(foe, before);
    const stood = (heart?.stood ?? before).map((trigger) => `stood ${trigger}`);
    const paid = new Map(known.flatMap(({ what, id, count }) => (what === "paid" ? [[id, count] as const] : [])));
    if (heart?.breaks) {
      const text = `loses heart${heart.rolled ? ` (morale: ${heart.rolled})` : ""} and ${heart.breaks}`;
      return {
        id: foe.id,
        name: foe.name,
        value: own.value,
        max: own.max,
        held: own.held,
        does: [`${text}, out of the fight from here on. The Engine takes it off the list`],
        effects: [{ member: foe.id, sheet: [], self: own.value, lines: [{ who: foe.name, what: text, results: [] }] }],
      };
    }
    if (heart?.rolled) {
      const text = `keeps its nerve (morale: ${heart.rolled})`;
      said.push(text);
      wrote.push({ member: foe.id, sheet: [], lines: [{ who: foe.name, what: text, results: [] }] });
    }
    let now = turnOf(running, foe.id);
    let struck = false;
    for (let act = 0; act < FOE_ACTS; act++) {
      const menu = rulesetCombatOptions(definition, now, foe.id).filter(
        // One foe a round wrestles or shoves: three of them grappled the same wizard and nobody struck a blow.
        (option) => tellable(option) && option.id !== DODGE && (option.kind !== "contest" || !wrestled),
      );
      const harms = menu.filter((option) => foe.actions.some((one) => one.id === option.id && one.damage));
      // Its last act is a blow where it has not struck yet, not one more thing to get ready with.
      // Nor does it spend two replies running on getting ready: a thug took cover round after round.
      const due = act === FOE_ACTS - 1 || known.some(({ what }) => what === "idle");
      const from = !struck && due && harms.length ? harms : menu;
      const firstOf = (options: RulesetCombatOption[]) => {
        const ranked = options.length
          ? rankRulesetChoices(definition, state, now, foe.id, 40, options)
              .map(({ candidate }) => candidate.action)
              .filter((action) => tellable(action.option))
          : [];
        return ranked.find((action) => !crowded(foe.id, action.choice.targetIds)) ?? ranked[0];
      };
      // (one in two minds about its next move strikes: two orcs stood idle beside a fallen cleric)
      const best = firstOf(from) ?? (struck ? undefined : firstOf(harms));
      if (!best) break;
      struck ||= harms.some((one) => one.id === best.option.id);
      const { option, choice } = best;
      wrestled ||= option.kind === "contest";
      let done: ReturnType<typeof play>;
      try {
        done = play(now, choice, `${foe.id}:${act}`);
      } catch (error) {
        logger.debug(error, "[game/narrated] A foe's move could not be thrown");
        break;
      }
      if (!done) break;
      for (const cost of [option.cost ?? []].flat())
        if ("pool" in cost && cost.pool) paid.set(cost.pool, (paid.get(cost.pool) ?? 0) + cost.amount);
      const nameOf = (id: string) => base.combatants.find((one) => one.id === id)?.name ?? id;
      const at = (choice.targetIds ?? []).filter((id) => id !== foe.id);
      for (const id of at) beset.set(id, (beset.get(id) ?? new Set()).add(foe.id));
      const told = (before: RulesetEncounterState, done: NonNullable<ReturnType<typeof play>>) => {
        const did = effects(definition, before, done.encounter, done.events, cards);
        const roll = done.events.flatMap((event) =>
          event.type === "attack"
            ? [
                event.pool
                  ? event.pool.symbols
                    ? `${event.total} net successes`
                    : `${event.total} successes against ${event.defense}`
                  : `${event.total} against ${event.defense}`,
              ]
            : [],
        );
        const outcome = [...new Set([...at, ...did.keys()])]
          .filter((id) => id !== foe.id)
          .flatMap((id) =>
            did.get(id) ? [`${at.length === 1 && at[0] === id ? "" : `${nameOf(id)}: `}${did.get(id)!.said}`] : [],
          )
          .join("; ");
        const answers = done.answers
          .map(({ line: { who, what, cost } }) => `(${who} answers with ${what}${cost ? `, for ${cost}` : ""})`)
          .join(" ");
        const lines: GameFightLine[] = [
          {
            who: foe.name,
            what: option.label,
            results: [...new Set([...at, ...did.keys()])].flatMap((id) =>
              id !== foe.id && (did.get(id)?.said || at.includes(id))
                ? [{ to: nameOf(id), ...(did.get(id)?.shown ?? {}) }]
                : [],
            ),
          },
          ...done.answers.map(({ line }) => line),
        ];
        const sheet = [...did].flatMap(([id, { sheet }]) =>
          cards.has(id)
            ? sheet.map((tag) =>
                roll.length === 1
                  ? tag.replace(/(\bfrom="[^"]*)"/u, (_, from: string) => `${from} (${roll[0]})"`)
                  : tag,
              )
            : [],
        );
        const harm = sum([...did].map(([id, { harm }]) => (cards.has(id) ? harm : 0)));
        const paid = done.answers.map((one) => ({
          ...one,
          sheet: sheet.filter(
            (tag) => /\bop="(?:spend|use)"/u.test(tag) && key(attribute(tag, "who")) === key(quoted(one.by)),
          ),
        }));
        const passing = [...did].flatMap(([id, { passing: items }]) => (items ? [{ to: nameOf(id), items }] : []));
        const mends = [...did].flatMap(([id, { harm }]) => (harm && !cards.has(id) ? [{ id, harm }] : []));
        const said = [answers, outcome].filter(Boolean).join(" ");
        return { said, lines, sheet, harm, answers: paid, passing, mends };
      };
      const plain = told(now, done);
      const bare = (before: RulesetEncounterState, thrown: typeof plain): ToldBlow => {
        const without = thrown.answers.some(({ uses }) => uses) && play(before, choice, `${foe.id}:${act}`, true);
        const { sheet, lines, passing, mends } = without ? told(before, without) : thrown;
        return {
          sheet: thrown.sheet,
          passing: thrown.passing,
          lines: thrown.lines,
          mends: thrown.mends,
          ...(thrown.answers.length ? { answers: thrown.answers } : {}),
          ...(without ? { tired: { sheet, lines, passing, mends } } : {}),
        };
      };
      // What the party does first in the same reply, a raised shield, a blessing, counts against it: the same dice again.
      const unless = guards
        .filter(({ member }) => at.includes(member))
        .flatMap(({ by, said, member, tracked, dodging }) => {
          const kept = {
            ...now,
            combatants: now.combatants.map((one) =>
              one.id === member
                ? {
                    ...one,
                    tracked: [...one.tracked, ...tracked],
                    flags: { ...one.flags, ...(dodging ? { dodging } : {}) },
                  }
                : one,
            ),
          };
          try {
            const other = play(kept, choice, `${foe.id}:${act}`);
            const first = other && told(kept, other);
            const used = answeredWith.get(by) ?? new Set<string>();
            answeredWith.set(by, used);
            // One reaction a round: a raised shield blocked three blows of it.
            const again = first?.answers.some((one) => one.uses && used.has(`${key(one.by)}/${one.uses}`));
            const tired = again ? play(kept, choice, `${foe.id}:${act}`, true) : null;
            const guarded = tired ? told(kept, tired) : first;
            if (!guarded || guarded.harm > plain.harm) return [];
            // (a miss against a raised shield is one against its better armor in the list)
            if (guarded.said === plain.said && JSON.stringify(guarded.lines) === JSON.stringify(plain.lines)) return [];
            for (const one of guarded.answers) if (one.uses) used.add(`${key(one.by)}/${one.uses}`);
            return [{ by, who: said, said: guarded.said, blow: bare(kept, guarded) }];
          } catch (error) {
            logger.debug(error, "[game/narrated] A foe's move could not be thrown against a guard");
            return [];
          }
        });
      // Whoever is healed first in the same reply may stay up: a Second Wind drunk before the blow still ended out cold.
      const felled = at.length === 1 && cards.has(at[0]!) ? at[0]! : undefined;
      const falls = felled && plain.lines[0]!.results.some(({ to, falls }) => falls && to === nameOf(felled));
      let healed: ToldBlow | undefined;
      const whole = falls ? withFullHealth(definition, now, felled) : null;
      if (whole)
        try {
          const other = play(whole, choice, `${foe.id}:${act}`);
          const hale = other && told(whole, other);
          if (hale && !hale.lines[0]!.results.some(({ falls }) => falls)) {
            healed = bare(whole, hale);
            unless.push({
              by: "",
              who: `${nameOf(felled!)} is healed enough before it to stay up`,
              said: hale.said,
              blow: healed,
            });
          }
        } catch (error) {
          logger.debug(error, "[game/narrated] A foe's move could not be thrown at somebody healed first");
        }
      const alike = new Map<string, string[]>();
      for (const one of unless.filter(({ said }) => said !== plain.said))
        alike.set(one.said, [...(alike.get(one.said) ?? []), one.who]);
      said.push(
        `${option.label}${at.length ? ` at ${[...new Set(at)].map(nameOf).join(", ")}` : ""}${plain.said ? `: ${plain.said}` : ""}${[
          ...alike,
        ]
          .map(([came, by]) => ` (but if ${by.join(" or ")} in this reply: ${came || "nothing comes of it"})`)
          .join("")}`,
      );
      wrote.push({
        member: at[0] ?? foe.id,
        ...bare(now, plain),
        ...(healed ? { healed } : {}),
        ...(unless.some(({ by }) => by)
          ? { unless: unless.filter(({ by }) => by).map(({ by, blow }) => ({ by, ...blow })) }
          : {}),
      });
      now = done.encounter;
      if (now.order[now.turn] !== foe.id) break;
    }
    running = now;
    const { value, max, held } = own;
    const last = now.combatants.find((one) => one.id === foe.id) ?? foe;
    const labels = new Map(definition.sheet.live.conditions.map((one) => [one.id, one.label]));
    const gets = last.tracked.flatMap((entry) =>
      (entry.rounds === null || entry.rounds > 1) && !foe.tracked.some(({ condition }) => condition === entry.condition)
        ? [heldText(labels.get(entry.condition) ?? entry.condition, { ...entry, rounds: entry.rounds ?? HELD_ON })]
        : [],
    );
    const memory = [
      ...stood,
      ...Object.entries(last.uses).flatMap(([id, left]) => {
        const spent =
          (foe.uses[id] ?? left) - left + (known.find((one) => one.what === "used" && one.id === id)?.count ?? 0);
        return spent > 0 ? [`used ${id} ${spent}`] : [];
      }),
      ...last.spent.map((id) => `waits ${id}`),
      ...(struck || !said.length ? [] : ["idle turn"]),
      ...[...paid].map(([pool, amount]) => `paid ${pool} ${amount}`),
    ];
    return {
      id: foe.id,
      name: foe.name,
      value,
      max,
      held,
      ...(memory.length ? { memory } : {}),
      ...(gets.length ? { gets } : {}),
      does: said,
      effects: wrote,
    };
  });
  // Whoever lies dying is a round nearer to it, or steadies. (Death saves are thrown and told on their own.)
  const dying = definition.combat?.dying;
  const ends: NonNullable<ToldRound["ends"]> = [];
  if (dying && dying.kind !== "saves")
    for (const one of base.combatants.filter(({ id }) => cards.has(id))) {
      if (!one.down || one.stable || one.defeated) continue;
      const done = beginning(base, one.id);
      const effect = done && effects(definition, base, done.encounter, done.events, cards).get(one.id);
      const now = done?.encounter.combatants.find(({ id }) => id === one.id);
      if (!effect?.sheet.length || !now) continue;
      const track = effect.sheet.flatMap((tag) => {
        const [name, to] = [attribute(tag, "track"), attribute(tag, "to")];
        return name && to ? [`${name} ${to}`] : [];
      });
      ends.push({
        id: one.id,
        member: one.name,
        said: `${now.defeated ? "dies" : !now.down ? "comes round" : now.stable ? "stops dying and lies out cold" : "is still dying"}${track.length ? ` (${track.join(", ")})` : ""}`,
        sheet: effect.sheet,
      });
    }
  // What burns or bleeds somebody, and what closes their wounds or fills their points again, does so once a round.
  for (const one of base.combatants.filter(({ id }) => cards.has(id))) {
    if (one.down || one.defeated) continue;
    const done = beginning(base, one.id);
    const effect = done && effects(definition, base, done.encounter, done.events, cards).get(one.id);
    const sheet = effect?.sheet.filter((tag) => /\bop="(?:damage|restore)"/u.test(tag)) ?? [];
    const { harm, kind, healed, points } = effect?.shown ?? {};
    const said = [
      harm ? `takes ${harm}${kind ? ` ${kind}` : ""}` : "",
      healed ? `heals ${healed}` : "",
      ...(points ?? []).map(({ label, by }) => `${label} ${by > 0 ? "+" : ""}${by}`),
    ].filter(Boolean);
    if (sheet.length && said.length)
      ends.push({ id: one.id, member: one.name, said: said.join(", "), sheet, going: true });
  }
  const wakes = (definition.combat?.conditions ?? []).flatMap((one) =>
    one.effects?.includes("ends-on-damage") || one.endsWhen?.includes("damaged")
      ? [definition.sheet.live.conditions.find(({ id }) => id === one.condition)?.label ?? one.condition]
      : [],
  );
  return {
    foes: does,
    party,
    ...(ends.length ? { ends } : {}),
    ...(wakes.length ? { wakes } : {}),
    ...(turns > 1 ? { turns } : {}),
    ...(passing.size ? { passing } : {}),
    ...(over.length ? { over } : {}),
    ...(input.shaken?.length ? { shaken: input.shaken } : {}),
  };
}

const ordinal = (at: number) => ["1st", "2nd", "3rd"][at] ?? `${at + 1}th`;

/** The outcomes of one throw in words, those alike together: "any foe: hit, 8 slashing". */
function throwText(
  at: ReadonlyMap<string, ToldEffect>,
  nameOf: (id: string) => string,
  all: number,
  /** It is done to one of them only: a Hold Person cast at one orc was told of both. */
  one: boolean,
): string {
  const alike = new Map<string, string[]>();
  for (const [id, { said }] of at) if (said) alike.set(said, [...(alike.get(said) ?? []), nameOf(id)]);
  if (alike.size === 1 && all > 1 && at.size === all)
    return `${one ? "the one it is at" : "whoever it is at"}: ${[...alike.keys()][0]}`;
  return [...alike].map(([said, names]) => `${names.join(one ? " or " : ", ")}: ${said}`).join(" / ");
}

/** The round as the Game Master is given it. */
export function toldRoundText(round: ToldRound): string {
  const names = new Map([...round.foes, ...round.party].map(({ id, name }) => [id, name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  const foes = round.foes.length;
  return [
    "THIS ROUND OF THE FIGHT. The Engine has already rolled all of it, and keeps every number itself. You tell the story of these results. Never roll for an attack, a spell or a save in this fight, never make up damage, and never change who was hit.",
    'THE PARTY ACTS FIRST. For each thing on this list that one of the party does in this reply, write [act: who="Name" does="Action" at="Target"] at the point where it happens, with the action as written here and a target by its name here (several: "Orc 1, Orc 2"). Tell at once how it turns out, exactly as the list says: these are no checks and have no branch blocks. The player\'s own character does only what the player wrote. Every companion who is up does something of their own. ' +
      (round.turns
        ? `In one reply each of them has ${round.turns} actions. Each thing on the list takes one, unless it says how many. Write an [act: ...] of its own for every one of them, each attack too: their 1st, 2nd and 3rd attack of the reply, whatever the weapon, come out as the list says.`
        : 'In one reply each of them takes one action and at most one bonus action. An action with several attacks makes all of them, in one [act: ...]: at="Orc 1" for all of them at one foe, at="Orc 1, Orc 2" for the first at one and the rest at the other. Tell every one of them, hit or miss.') +
      " Everything on the list is at hand, its weapons too, whatever the inventory says." +
      " Write no [sheet: ...] command for what an [act: ...] costs, harms or heals: the Engine writes it.",
    ...(round.party.every(({ down }) => down)
      ? [
          "NOBODY OF THE PARTY CAN ACT. Whatever the player asks of them does not happen: say so, and why. The fight is lost: tell what the foes do with them, and end it with another [state: ...].",
        ]
      : []),
    ...(round.shaken?.length
      ? [
          `BEFORE ANYTHING ELSE, each of these had a save against what holds them. Tell it: ${round.shaken
            .map(
              ({ who, label, free, roll }) =>
                `${who} is ${free ? "no longer" : "still"} ${label}${roll ? ` (rolled ${roll.total} against ${roll.against})` : ""}`,
            )
            .join("; ")}.`,
        ]
      : []),
    ...round.party.map(
      ({ name, down, actions, ready, cannot, raised }) =>
        `- ${name}${down ? " is down and does nothing." : raised ? " is down, and does nothing unless a friend heals them earlier in this reply. Then:" : ready ? ` (first ${ready.join(" and ")}, as the player wrote, which leaves them their action in this same reply; everything else here already counts it):` : ":"}${actions
          .map((one) => {
            const said = one.throws.map(({ at, self }, nth) => {
              const text =
                throwText(at, nameOf, one.side === "foe" ? foes : 0, one.most === 1) +
                (self ? `, and for ${name} themselves: ${self}` : "");
              const more = one.strikes > 1 && nth === one.strikes ? "with one more action: " : "";
              return one.throws.length > 1
                ? `${more}${ordinal(nth)} ${one.strikes > 1 ? "attack" : "use"} ${text}`
                : text;
            });
            // What the whole action does to each foe on its own, so that nobody has to count.
            const fells = round.foes.filter(
              ({ id, value }) =>
                sum(one.throws.slice(0, one.strikes).map(({ at }) => Math.max(0, at.get(id)?.harm ?? 0))) >= value,
            );
            const about = [
              one.strikes > 1 ? `${one.strikes} attacks with one action, all in one [act]` : "",
              one.strike && actions.some(({ strikes }) => strikes > 1)
                ? "takes the place of one attack of the action"
                : "",
              one.more ? "gives one more action in this reply" : "",
              one.price ? `${one.price} actions` : "",
              one.bonus ? "bonus action" : "",
              one.asked ? "the player asks for this now: write its [act: ...]" : "",
              one.cost,
              one.most > 1 ? `up to ${one.most} targets` : "",
            ].filter(Boolean);
            return `\n  - ${one.label}${about.length ? ` (${about.join("; ")})` : ""}${said.some(Boolean) ? `: ${said.join("; ")}` : ""}${fells.length ? `. By itself enough to fell ${fells.map(({ name }) => name).join(", ")}` : ""}`;
          })
          .join(
            "",
          )}${cannot?.length ? `\n  - The player asks for what ${name} cannot do now: ${cannot.join(", ")}. Tell that it does not happen, or goes on as it was, write no [act: ...] for it, and put nothing else in its place.` : ""}`,
    ),
    ...(round.party.length && round.party.every(({ down }) => down)
      ? [
          "Nobody of the party is on their feet, so the party has lost this fight. Tell in this reply what the foes do with them, and end the fight with another [state: ...].",
        ]
      : []),
    "THEN EVERY FOE THAT STILL STANDS ACTS, exactly like this. Tell each one, with whom it hits or misses. The Engine writes their harm on the sheets: write no damage command for it.",
    ...round.foes.map(
      ({ name, value, max, held, does }) =>
        `- ${name} (health ${value < max ? `${value} of ` : ""}${max}${held.length ? `; ${held.join(", ")}` : ""}): ${does.length ? does.join("; then ") : "holds back and does nothing"}.`,
    ),
    "Nobody is wounded, held, or loses or gains anything beyond what these results say, and nobody is hit but whom they name: no shot or blow at anybody else, no other wound, no blood. Where a result changes something about somebody, a counter that rises, a condition, a harder or easier next roll, let the story show what it comes from.",
    "Take the party's harm from a foe's health: one with none left falls in that moment, does not act, and never acts again. One with health left never dies or falls. A foe who by a result of the party does nothing in this reply does not do what its line says: tell nothing of that. When a foe flees, gives up or is otherwise out of the fight while it has health left, write [foe_out: its name]; it then does nothing more. The Engine writes [foes: ...] itself: write it only when somebody new joins the foes, with only the new ones in it. A [sheet: ...] for the whole party gives its number to EACH of them: divide the experience for the fight among them first. When no foe is left, end the fight with another [state: ...] in that same reply. While a foe with health left is still there and hostile, the fight goes on and [state: ...] stays combat, unless the party gets away, gives up or comes to terms: write [foe_out: ...] for each foe left then too.",
    ...(round.ends?.length
      ? [
          `AT THE END OF THE ROUND, told last: ${round.ends.map(({ member, said, going }) => `${member} ${said}${going ? "" : ", unless somebody brought them out of danger in this reply"}`).join("; ")}.`,
        ]
      : []),
    "Getting ready, helping somebody or weakening a foe makes the party's own rolls better or worse from the next reply on, because this reply's rolls are made. Against what the foes do now it counts only where a foe's line says so.",
    "Where the list gives an action no result, nothing had to be rolled: tell what it does. In the story call them what fits the scene, and never print these numbers, names with numbers, or lists.",
  ].join("\n");
}

const ACT = /\[act:([^\]]*)\]/giu;
const ACT_ANY = /\[act:/iu;
const ACT_PARTS = /\[([^\][:=]+)\]\s*\[act\]\s*\[([^\][:=]+)\](?:\s*\[([^\][:=]+)\])?/giu;
const FOE_STATE = /\[foe_state:([^\]]*)\]/iu;
const FOE_OUT = /\[foe_out:([^\]]*)\]/giu;
const attribute = (body: string, name: string) =>
  new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "iu").exec(body)?.[1]?.trim() ?? "";
const words = (text: string) =>
  key(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** The one a name means: itself, else whoever's name holds all its words, the most hurt first. */
function named<T extends { name: string }>(said: string, among: readonly T[]): T | undefined {
  const exact = among.find((one) => key(one.name) === key(said));
  if (exact) return exact;
  const asked = words(said).filter((word) => !["the", "a", "an"].includes(word));
  if (!asked.length) return undefined;
  // (Orc 3 is not Orc 2, and Orc 1 who fell is not the next of them)
  const number = /\d+$/u.exec(said.trim())?.[0];
  const another = (name: string) => {
    const own = /\d+$/u.exec(name.trim())?.[0];
    return !!number && !!own && Number(own) !== Number(number);
  };
  return (
    among.find((one) => asked.every((word) => words(one.name).includes(word))) ??
    among.find((one) => !another(one.name) && words(toldFoeKind(one.name)).some((word) => asked.includes(word)))
  );
}

/** What the last reply left each foe in: "Orc 2" is "Asleep". */
export function toldFoesHeld(page: string): Map<string, string[]> {
  const list = FOE_STATE.exec(page)?.[1] ?? "";
  return new Map(
    list.split(";").flatMap((one) => {
      const [name, held] = one.split("=");
      return name?.trim() && held?.trim() ? [[key(name), held.split(",").map((each) => each.trim())] as const] : [];
    }),
  );
}

export interface ToldRoundWritten {
  content: string;
  /** Everything the Engine writes on the sheets for the round, in the order it happened. */
  sheet: string;
  /** The last foe fell or left in this reply. */
  over: boolean;
  /** Who was brought back from dying in this reply, by name: no dying save of theirs counts. */
  raised?: string[];
  /** What the party's items hold now, for the bag. */
  items: RulesetFightItemChange[];
  /** The round as the player may read it: who did what, and how it came out. */
  shown: GameFightRound;
}

/** The reply with the round written into it: dice cards where the party acted, and the foes as they now stand. */
export function writeToldRound(round: ToldRound, told: string): ToldRoundWritten {
  // Whoever could not pay for the further action they asked for did not have it for what they did besides either.
  // Nor did whoever wrote it but never took it, lying down or aiming it at someone fallen: only what was paid for counts,
  // so that nobody strikes twice for an ability that still stands unspent on their sheet.
  // Told again without it, what somebody else paid with may be gone too: until everybody who gets one has paid.
  let granted: ReadonlySet<string> = new Set(round.party.map(({ id }) => id));
  for (;;) {
    const asked = new Set<string>();
    const paid = new Set<string>();
    const written = writeRound(round, told, granted, asked, paid);
    if ([...asked].every((id) => paid.has(id) || !granted.has(id))) return written;
    granted = new Set([...paid].filter((id) => granted.has(id)));
  }
}

function writeRound(
  round: ToldRound,
  told: string,
  /** Who gets a further action where they ask for one. */
  granted: ReadonlySet<string>,
  /** Who asked for one and who paid for it, filled in as the round is written. */
  asked: Set<string>,
  paid: Set<string>,
): ToldRoundWritten {
  // Some models write the command as brackets of its parts, which showed on the page and did nothing.
  let reply = told.replace(ACT_PARTS, (all, who: string, what: string, at: string | undefined) =>
    named(who, round.party) ? `[act: who="${who.trim()}" does="${what.trim()}" at="${(at ?? "").trim()}"]` : all,
  );
  const labels = round.party.flatMap(({ id, down, actions }) =>
    down ? [] : actions.map(({ label }) => ({ id, label })),
  );
  // Or the bare name of the action on a line of its own.
  if (!ACT_ANY.test(reply))
    reply = reply.replace(/^[ \t]*[[(*_-]*([^\n[\]]{3,80}?)[\])*_.]*[ \t]*$/gmu, (line, said: string) => {
      const action = labels.find(({ label }) => key(label) === key(said));
      const who = round.party.find(({ id }) => id === action?.id);
      return action && who ? `[act: who="${quoted(who.name)}" does="${quoted(action.label)}"]` : line;
    });
  const acts = [...reply.matchAll(ACT)].map(([, body]) => ({
    who: named(attribute(body!, "who"), round.party)?.id,
    what: key(attribute(body!, "does")),
  }));
  // An attack the player asked for in so many words, of somebody the reply has do nothing, is made all the same.
  const omitted = round.party.flatMap(({ id, name, down, actions, ready = [] }) => {
    const asked = actions.find((one) => one.asked && one.attack && !ready.includes(one.label));
    const acted = acts.some(({ who, what }) => who === id && !ready.some((label) => key(label) === what));
    return asked && !down && !acted
      ? [` [act: who="${quoted(name)}" does="${quoted(asked.label)}" at="${quoted(asked.askedAt ?? "")}"]`]
      : [];
  });
  // What somebody got ready with is paid for where the reply forgot to write it.
  const forgotten = round.party.flatMap(({ id, name, ready = [] }) =>
    acts.some(({ who }) => who === id) || omitted.some((act) => act.startsWith(` [act: who="${quoted(name)}"`))
      ? ready
          .filter((label) => !acts.some(({ who, what }) => who === id && what === key(label)))
          .map((label) => `[act: who="${quoted(name)}" does="${quoted(label)}"] `)
      : [],
  );
  const content = forgotten.join("") + reply + omitted.join("");
  const left = new Map(round.foes.map((foe) => [foe.id, foe.value]));
  const standing = () =>
    round.foes.filter((foe) => (left.get(foe.id) ?? 0) > 0).sort((a, b) => left.get(a.id)! - left.get(b.id)!);
  const sheet: string[] = [];
  const held = new Map(round.foes.map((foe) => [foe.id, [...foe.held]]));
  const out = new Set<string>();
  const hurt = (id: string, harm: number) => {
    left.set(id, Math.max(0, left.get(id)! - harm));
    if (harm > 0)
      held.set(id, (held.get(id) ?? []).filter((item) => !round.wakes?.includes(heldRead(item).label)).map(saveDue));
  };
  // What each of the party has left to pay with, as the reply spends it: two actions were each paid with the last slot.
  const pools = new Map(
    round.party.map(({ name, pools: had }) => [
      key(quoted(name)),
      new Map([...(had ?? [])].map(([pool, one]) => [pool, { ...one }])),
    ]),
  );
  const poolOf = (tag: string) => pools.get(key(attribute(tag, "who")))?.get(key(attribute(tag, "pool")));
  const lacks = (tags: readonly string[]) => {
    const asks = new Map<{ value: number }, number>();
    for (const tag of tags) {
      const pool = attribute(tag, "op") === "spend" ? poolOf(tag) : undefined;
      if (pool) asks.set(pool, (asks.get(pool) ?? 0) + Number(attribute(tag, "amount")));
    }
    return [...asks].some(([{ value }, amount]) => amount > value);
  };
  const writes = (tags: readonly string[]) => {
    for (const tag of tags) {
      const [pool, op, amount] = [poolOf(tag), attribute(tag, "op"), Number(attribute(tag, "amount"))];
      if (!pool || !amount) continue;
      if (op === "spend" || op === "damage") pool.value = Math.max(0, pool.value - amount);
      if (op === "restore") pool.value = Math.max(pool.value, Math.min(pool.max, pool.value + amount));
    }
    sheet.push(...tags);
  };
  /** What was taken out of the party's items, by the item and what of it is counted. */
  const drawn = new Map<string, ToldItemSpent & { who: string }>();
  const wellness = new Map(
    round.party.flatMap(({ id, health }) => (health === undefined ? [] : [[id, health] as const])),
  );
  const spentBy = new Map<string, Set<string>>();
  const healed = new Set<string>();
  const made = new Map<string, number>();
  const usedBy = new Set<string>();
  /** What was done at whom, for whatever a foe does otherwise because of it, and who was saved from dying. */
  const did = new Set<string>();
  const saved = new Set<string>();
  const shot = new Map<string, { who: string; item: string; count: number; held: number }>();
  const lines: GameFightLine[] = (round.shaken ?? []).map(({ who, label, free, roll }) => ({
    who,
    what: label,
    results: [
      {
        to: who,
        ...(roll ? { rolls: [{ ...roll, result: free ? ("saves" as const) : ("fails" as const) }] } : { works: free }),
      },
    ],
  }));
  // What the player asked for and nobody could do has a line too: a spell was dropped without a word.
  for (const { name, cannot } of round.party)
    for (const what of cannot ?? []) {
      const why = / \(([^)]*)\)$/u.exec(what)?.[1];
      lines.push({
        who: name,
        what: what.replace(/ \([^)]*\)$/u, ""),
        results: [{ to: name, note: "notPossible" as const, ...(why ? { text: why } : {}) }],
      });
    }
  const passing = new Map([...(round.passing ?? [])].map(([who, items]) => [who, [...items]]));
  /** What was put on somebody in this very reply, which an attack in it did not use up. */
  const started = new Set<string>();
  const attacked = new Set<string>();
  const begins = (to: string, items: readonly string[]) => {
    const names = items.map(passingLabel);
    for (const name of names) started.add(`${to}/${name}`);
    passing.set(to, [...(passing.get(to) ?? []).filter((item) => !names.includes(passingLabel(item))), ...items]);
  };
  /** What somebody held on to since an earlier reply is over for everybody it was on. */
  const released = new Set<string>();
  const letsGo = ({ name, holds }: ToldRound["party"][number]) => {
    if (!holds || released.has(name)) return;
    released.add(name);
    passing.set(
      name,
      (passing.get(name) ?? []).filter((item) => !item.startsWith(`${holds.note}: `)),
    );
    for (const label of holds.conditions) {
      for (const { name: whose } of round.party) {
        const items = passing.get(whose) ?? [];
        if (!items.some((item) => passingLabel(item) === label)) continue;
        passing.set(
          whose,
          items.filter((item) => passingLabel(item) !== label),
        );
        sheet.push(`[sheet: who="${quoted(whose)}" op="condition" condition="${label}" state="off"]`);
      }
      for (const [id, items] of held)
        held.set(
          id,
          items.filter((item) => heldRead(item).label !== label),
        );
    }
  };
  // Whoever held on to a spell nobody is under any more has nothing left to hold on to.
  for (const { name, note } of round.over ?? [])
    sheet.push(`[sheet: who="${quoted(name)}" op="note" field="${quoted(note)}" value=""]`);
  const stems = (text: string) => words(text).map((word) => word.replace(/(?:ing|s)$/u, ""));
  let sequence = false;
  const doing = (body: string) => {
    const who = named(attribute(body, "who"), round.party);
    const what = attribute(body, "does");
    const action =
      who &&
      (who.actions.find((one) => key(one.label) === key(what)) ??
        who.actions.find((one) => words(what).length && words(one.label).every((word) => words(what).includes(word))) ??
        who.actions.find((one) => words(what).length && words(what).every((word) => words(one.label).includes(word))) ??
        // ("Claw" for "Claws (Crinos)")
        who.actions.find((one) => stems(what).length && stems(what).every((word) => stems(one.label).includes(word))));
    return who && action && !who.down && !(who.raised && sequence && !healed.has(key(who.name)))
      ? { who, action }
      : null;
  };
  // How often each action is written: one command stands for all the attacks of an action, unless there are more
  // commands than actions, which are then an attack each.
  const times = new Map<string, number>();
  const furthered = new Set<string>();
  const instead = new Map<string, number>();
  const acting = new Map<string, number>();
  const alone = (id: string, action: { attack?: unknown; main?: true }) =>
    !round.turns && !!action.attack && !!action.main && furthered.has(id) && acting.get(id) === 1;
  const mainsOf = new Map<string, string[]>();
  const actionsOf = new Map<string, number>();
  for (const [, body] of content.matchAll(ACT)) {
    const does = doing(body!);
    if (!does) continue;
    const count = `${does.who.id}:${does.action.label}`;
    times.set(count, (times.get(count) ?? 0) + 1);
    if (does.action.more) {
      asked.add(does.who.id);
      if (granted.has(does.who.id)) furthered.add(does.who.id);
    }
    if (does.action.main && !does.action.more && !does.action.strike)
      acting.set(does.who.id, (acting.get(does.who.id) ?? 0) + 1);
    if (does.action.strike) instead.set(does.who.id, (instead.get(does.who.id) ?? 0) + 1);
  }
  // (from here on in the order it is told: who lies at no health acts only once a friend has healed them)
  sequence = true;
  let written = content.replace(ACT, (_, body: string) => {
    const { who, action } = doing(body) ?? {};
    if (!who || !action) {
      logger.info("[game/narrated] An action of the story is not on its list: %s", body.trim().slice(0, 200));
      return "";
    }
    const count = `${who.id}:${action.label}`;
    // (where a turn has several actions, every attack in it counts, whatever it is made with)
    const counted = round.turns && action.attack ? `${who.id}:` : count;
    const first = made.get(counted) ?? 0;
    // (what somebody gets ready with does its work once, and is paid for once)
    const same = action.side === "self" && !action.more && !action.throws.some(({ at }) => at.get(who.id)?.harm);
    if (first > 0 && (same || who.ready?.includes(action.label))) return "";
    const [taken, mains] = [actionsOf.get(who.id) ?? 0, mainsOf.get(who.id) ?? []];
    // Where a turn has several actions, no more of them than it has.
    if (round.turns && action.main) {
      const after = taken + (action.price ?? 1);
      if (after > round.turns + (furthered.has(who.id) ? 1 : 0)) return "";
      actionsOf.set(who.id, after);
    }
    // One action a turn, and one more where something gives it: a reply that told its round twice healed and paid twice.
    if (!round.turns && action.main && !(action.strike && who.actions.some(({ strikes }) => strikes > 1))) {
      const most = 1 + (furthered.has(who.id) ? 1 : 0);
      const again = mains.includes(action.label);
      if (again ? !action.attack && mains.length >= most : mains.length >= most && !action.asked) return "";
      if (action.attack && first >= action.strikes * most) return "";
      if (!again || !action.attack) mainsOf.set(who.id, [...mains, action.label]);
    }
    const swings =
      times.get(count)! > (furthered.has(who.id) ? 2 : 1)
        ? 1
        : action.strikes > 1 && first === 0
          ? Math.max(
              1,
              // (written once and nothing else done with the further action: it is made with both)
              action.strikes * (alone(who.id, action) ? 2 : 1) - (instead.get(who.id) ?? 0),
            )
          : action.strikes;
    made.set(counted, first + swings);
    const thrownAt = (nth: number) => action.throws[Math.min(nth, action.throws.length - 1)]!;
    const among: ReadonlyArray<{ id: string; name: string }> = action.side === "foe" ? standing() : round.party;
    const said = attribute(body, "at")
      .split(/[,;]| and /u)
      .flatMap((name) => {
        if (!name.trim()) return [];
        // (a blow at one who has fallen is at them, and not at the next)
        const fell = action.side === "foe" && round.foes.find((foe) => key(foe.name) === key(name));
        return [fell || named(name, among)];
      })
      .flatMap((one) => (one ? [one.id] : []));
    // Help that names nobody goes to whoever it helps most.
    const helped = [...thrownAt(first).at].sort(([, a], [, b]) => a.harm - b.harm)[0];
    const fallback =
      action.side === "foe"
        ? standing()[0]?.id
        : action.side === "friend" && helped && helped[1].harm < 0
          ? helped[0]
          : who.id;
    const aimed = [...new Set(said.length ? said : fallback ? [fallback] : [])];
    const cards: string[] = [];
    const line: GameFightLine = {
      who: who.name,
      what: action.label,
      ...(action.cost ? { cost: action.cost } : {}),
      results: [],
    };
    // Nobody pays for a blow at whoever is down already.
    if (action.side === "foe" && !aimed.some((id) => (left.get(id) ?? 1) > 0)) {
      lines.push({
        who: who.name,
        what: action.label,
        results: [{ to: attribute(body, "at") || who.name, note: "alreadyDown" as const }],
      });
      return "";
    }
    // Nor for healing that closes no wound.
    const idle = (id: string) => thrownAt(first).at.get(id)?.shown?.note === "noHealing";
    if (action.side !== "foe" && aimed.length && aimed.every(idle)) {
      lines.push({
        who: who.name,
        what: action.label,
        results: aimed.map((id) => ({
          to: round.party.find((one) => one.id === id)?.name ?? "",
          note: "noHealing" as const,
        })),
      });
      return "";
    }
    lines.push(line);
    usedBy.add(`${key(who.name)}/${key(action.label)}`);
    for (let nth = first; nth < first + swings; nth++) {
      const thrown = thrownAt(nth);
      // (the note of what they hold on to stands once it holds one of those it is at)
      const byTarget = aimed.flatMap((id) => (thrown.ownAt?.has(id) ? [thrown.ownAt.get(id)!] : []));
      const own =
        byTarget.find((tags) => tags.some((tag) => attribute(tag, "op") === "note" && attribute(tag, "value"))) ??
        byTarget[0] ??
        thrown.own;
      const pays = action.strikes < 2 || nth % action.strikes === 0;
      const { item } = thrown;
      const from = item && `${item.stack.id}/${item.counts}/${item.more ?? ""}`;
      const { by: gone = 0, from: had = item?.from ?? 0 } = (from && drawn.get(from)) || {};
      const takes = item && (pays || item.counts === "loaded") ? item.by : 0;
      const bag = action.shoots && `${who.id}/${key(action.shoots.item)}`;
      // Nobody does what they have nothing left for.
      if (
        (pays && lacks(own)) ||
        (action.more && !granted.has(who.id)) ||
        (item && gone + takes > had) ||
        (action.shoots && (shot.get(bag!)?.count ?? 0) + action.shoots.per > action.shoots.held)
      ) {
        if (nth === first) {
          line.results.push({ to: who.name, note: "notPossible" as const });
          // (what comes to nothing uses up none of their actions)
          actionsOf.set(who.id, taken);
          mainsOf.set(who.id, mains);
        }
        break;
      }
      if (action.more) paid.add(who.id);
      if (action.attack) attacked.add(who.name);
      if (action.limited && nth === 0) {
        const items = passing.get(who.name) ?? [];
        const had = items.map(toldMemory).find((one) => one?.what === "used" && one.id === action.limited)?.count ?? 0;
        passing.set(who.name, [
          ...items.filter((item) => toldMemory(item)?.id !== action.limited),
          `used ${action.limited} ${had + 1}`,
        ]);
      }
      // (a later throw is made with less left in it already: what is taken comes off what it held at first)
      if (item && takes) drawn.set(from!, { ...item, from: had, by: gone + takes, who: who.name });
      // Whoever holds on to something new lets go of what they held on to before: a Bless went on beside a Hold Person.
      if (
        own.some(
          (tag) =>
            attribute(tag, "op") === "note" && attribute(tag, "field") === who.holds?.note && attribute(tag, "value"),
        )
      )
        letsGo(who);
      // The later attacks of one action cost nothing again.
      if (pays) writes(own);
      for (const tag of own) {
        // What they hold on to by concentrating is over with the fight too.
        const [field, value] = [attribute(tag, "field"), attribute(tag, "value").replace(/[,;=]/gu, " ")];
        if (attribute(tag, "op") !== "note" || !field) continue;
        const others = (passing.get(who.name) ?? []).filter((item) => !item.startsWith(`${field}: `));
        passing.set(who.name, value ? [...others, `${field}: ${value}`] : others);
      }
      for (const tag of own) {
        const pool = attribute(tag, "pool");
        if (pool) spentBy.set(key(who.name), new Set([...(spentBy.get(key(who.name)) ?? []), key(pool)]));
      }
      // One attack after another: the next of those it names once the one before is down.
      const up = aimed.filter((id) => !left.has(id) || left.get(id)! > 0);
      const targets =
        action.strikes > 1 && action.most === 1
          ? up.slice(Math.min(nth - first, Math.max(0, up.length - 1))).slice(0, 1)
          : up.slice(0, action.most);
      if (!targets.length && action.side === "foe" && aimed.length && nth === first)
        line.results.push({
          to: round.foes.find(({ id }) => id === aimed[0])?.name ?? "",
          note: "alreadyDown" as const,
        });
      if (action.shoots && (nth === first || targets.length)) {
        const { item, per, held: most } = action.shoots;
        const from = `${who.id}/${key(item)}`;
        shot.set(from, { who: who.name, item, held: most, count: (shot.get(from)?.count ?? 0) + per });
      }
      for (const id of targets) {
        const effect = thrown.at.get(id);
        if (!effect) continue;
        const to = [...round.foes, ...round.party].find((one) => one.id === id)?.name ?? "";
        if (effect.passing) begins(to, effect.passing);
        // (their attacks of this reply count it already)
        if (who.ready?.includes(action.label))
          for (const item of effect.passing ?? []) started.delete(`${to}/${passingLabel(item)}`);
        did.add(`${count}@${id}`);
        if (effect.saved) saved.add(id);
        // One healing after another gives no more than the last of them may: a Preserve Life went past half of somebody's
        // health after a Healing Word in the same reply.
        const heals = effect.shown?.healed ?? 0;
        const room = Math.max(0, (effect.most ?? Infinity) - (wellness.get(id) ?? 0));
        const gives = effect.most === undefined ? heals : Math.min(heals, room);
        if (wellness.has(id)) wellness.set(id, wellness.get(id)! + gives);
        if (left.has(id)) {
          hurt(id, effect.harm);
          if (effect.now) held.set(id, [...new Set([...(held.get(id) ?? []), ...effect.now])]);
          if (effect.stops) out.add(id);
        } else {
          writes(
            gives === heals
              ? effect.sheet
              : effect.sheet.flatMap((tag) =>
                  attribute(tag, "op") !== "restore" || Number(attribute(tag, "amount")) !== heals
                    ? [tag]
                    : gives
                      ? [tag.replace(/amount="\d+"/u, `amount="${gives}"`)]
                      : [],
                ),
          );
          if (effect.sheet.some((tag) => /op="restore"/u.test(tag)))
            healed.add(key(round.party.find((one) => one.id === id)?.name ?? ""));
        }
        // (whether it falls is counted with everything done to it before)
        const falls = left.has(id) ? left.get(id) === 0 : effect.shown?.falls;
        const { falls: _, ...shown } = effect.shown ?? { text: effect.said };
        if (gives !== heals) {
          if (gives) shown.healed = gives;
          else {
            delete shown.healed;
            shown.note = "noHealing";
          }
        }
        line.results.push({ to, ...shown, ...(falls ? { falls: true as const } : {}) });
        cards.push(...effect.cards.map((card) => serializeResolvedSkillCheckTag(card)));
      }
      if (thrown.gains && targets.length) line.results.push({ to: who.name, ...thrown.gains });
    }
    return cards.join(" ");
  });
  // An attack the reply wrote as a check all the same counts too.
  for (const [, body] of content.matchAll(/\[skill_check:([^\]]*)\]/giu)) {
    const who = named(attribute(body!, "who"), round.party) ?? round.party[0];
    const harm = Number(/^\d+/u.exec(attribute(body!, "damage"))?.[0]);
    const foe = standing()[0];
    if (!harm || !foe || !who?.actions.some((one) => key(one.label) === key(attribute(body!, "skill")))) continue;
    hurt(foe.id, harm);
  }
  written = written.replace(FOE_OUT, (_, body: string) => {
    if (/^\s*(?:all|every|everyone|both|the (?:rest|others|remaining))\b/iu.test(body))
      for (const foe of standing()) left.set(foe.id, 0);
    for (const name of body.split(/[;,]/u)) {
      const foe = named(name, standing());
      if (foe) left.set(foe.id, 0);
    }
    return "";
  });
  const stands = () => round.foes.some((foe) => (left.get(foe.id) ?? 0) > 0);
  // The fight is not over in a reply that strikes at the foes while one of them still stands and is not said to be out of
  // it: three orcs fell to a Fireball, and the ogre beside them was gone; a held orc was left out as if it had fallen.
  const struck = round.foes.some((foe) => (left.get(foe.id) ?? 0) < foe.value);
  if (struck && stands())
    written = written.replace(/\[state:\s*(\w+)[^\]]*\]/giu, (tag, state: string) =>
      state.toLowerCase() === "combat" ? tag : "",
    );
  const states = [...written.matchAll(/\[state:\s*(\w+)\]/giu)].at(-1)?.[1]?.toLowerCase();
  const ended = !!states && states !== "combat";
  const standsYet = (foe: { id: string }) => (left.get(foe.id) ?? 0) > 0;
  if (!ended) {
    const busy = new Set<string>();
    const raised: ToldAnswer[] = [];
    for (const foe of round.foes)
      for (const one of foe.effects) {
        if (!standsYet(foe) || out.has(foe.id)) {
          raised.push(...(one.answers ?? []).filter(({ lasts }) => lasts));
          continue;
        }
        let blow: ToldBlow = one.unless?.find(({ by }) => did.has(by)) ?? one;
        const answers = blow.answers ?? [];
        const hit = round.party.find(({ id }) => id === one.member);
        const harmed = (by: ToldBlow, name = hit?.name) =>
          sum(
            (by.lines ?? []).flatMap(({ results }) => results.map(({ to, harm }) => (to === name ? (harm ?? 0) : 0))),
          );
        const has = hit && wellness.get(hit.id);
        if (blow.healed && has && has > harmed(blow.healed)) blow = blow.healed;
        // (one reaction a round, and none that cannot be paid for any more)
        if (
          blow.tired &&
          answers.some((one) => (one.uses && busy.has(`${key(one.by)}/${one.uses}`)) || lacks(one.sheet))
        )
          blow = blow.tired;
        // Everybody it catches is that much nearer to falling, not only the one it was aimed at.
        for (const { id, name } of round.party) {
          const harm = harmed(blow, name);
          if (!harm) continue;
          if (wellness.has(id)) wellness.set(id, Math.max(0, wellness.get(id)! - harm));
          passing.set(name, (passing.get(name) ?? []).map(saveDue));
        }
        // What went up against a foe who fell before it could strike goes up against the next: a wizard's armor was five
        // higher for a Shield nobody saw cast.
        const at = round.party.find(({ id }) => id === one.member)?.name;
        const now = raised.filter(({ by, sheet }) => at !== undefined && key(by) === key(at) && !lacks(sheet));
        for (const answer of now) raised.splice(raised.indexOf(answer), 1);
        // (it was thrown against what they held on to as the round began: a wound cannot shake what they let go of since)
        const free = at !== undefined && released.has(at) ? round.party.find(({ name }) => name === at) : undefined;
        const written = blow.sheet.filter(
          (tag) =>
            !free ||
            attribute(tag, "op") !== "note" ||
            attribute(tag, "field") !== free.holds?.note ||
            attribute(tag, "value"),
        );
        writes([...now.flatMap((answer) => answer.sheet), ...written]);
        // What a wound made somebody let go of is over for everybody it was on.
        for (const one of round.party) {
          const gone = (tag: string) =>
            named(attribute(tag, "who"), round.party)?.name === one.name &&
            attribute(tag, "op") === "note" &&
            one.holds?.note === attribute(tag, "field") &&
            !attribute(tag, "value");
          if (written.some(gone)) letsGo(one);
        }
        // Nothing it does for a friend who fell in the same reply is told of.
        const fell = (name: string) => round.foes.some((other) => key(other.name) === key(name) && !standsYet(other));
        const does = (blow.lines ?? []).filter(({ results }) => !results.length || results.some(({ to }) => !fell(to)));
        const told = !free
          ? does
          : does.map((line) => ({
              ...line,
              results: line.results.map(({ holds: _holds, broke: _broke, ...result }) => result),
            }));
        lines.push(...told, ...now.map(({ line }) => line));
        for (const { by, uses } of [...now, ...(blow.answers ?? [])]) if (uses) busy.add(`${key(by)}/${uses}`);
        for (const { to, items } of blow.passing ?? []) begins(to, items);
        if (blow.self) left.set(foe.id, Math.max(0, left.get(foe.id)! - blow.self));
        for (const { id, harm } of blow.mends ?? []) {
          const now = left.get(id) ?? 0;
          if (now <= 0) continue;
          hurt(id, harm);
          if (harm < 0) left.set(id, Math.max(now, Math.min(round.foes.find((one) => one.id === id)!.max, now - harm)));
        }
      }
  }
  // Nobody of the party was up in it: the fight is lost, its foes stand, and whoever lies dying is asked all the same.
  const lost = ended && !healed.size && round.party.every(({ id, down, raised }) => (down || raised) && !saved.has(id));
  for (const { member, said, going } of round.ends ?? [])
    if (going && !ended) lines.push({ who: member, what: said, results: [] });
  for (const one of round.ends ?? [])
    if (one.going ? !ended : (!ended || lost) && !saved.has(one.id)) {
      sheet.push(...one.sheet);
      if (!one.going) lines.push({ who: one.member, what: one.said, results: [] });
    }
  const up = round.foes.filter(standsYet);
  // What the reply wrote for the same wounds, costs and healing is the Engine's now.
  const kinds = new Set(round.foes.flatMap((foe) => words(toldFoeKind(foe.name))));
  written = written.replace(/\[sheet:([^\]]*)\]/giu, (tag, body: string) => {
    if (/\b(?:now|result)\s*=/iu.test(body)) return tag;
    const [op, who] = [key(attribute(body, "op")), key(attribute(body, "who"))];
    const from = words(attribute(body, "from"));
    if (op === "damage" && (!from.length || from.some((word) => kinds.has(word)))) return "";
    if (op === "spend" && spentBy.get(who)?.has(key(attribute(body, "pool")))) return "";
    if (op === "use" && usedBy.has(`${who}/${key(attribute(body, "name"))}`)) return "";
    if (op === "restore" && healed.has(who)) return "";
    return tag;
  });
  // A charge the round took is not used up again by the reply's own word for it.
  written = written.replace(createInventoryTagRegex(), (all, body: string) => {
    const tag = parseInventoryTagBody(body ?? "");
    const by = tag?.who ? named(tag.who, round.party)?.name : undefined;
    const taken = [...drawn.values()].filter(({ who }) => !tag?.who || who === by).map(({ name }) => key(name));
    return tag?.action === "use" && tag.items.length && tag.items.every((name) => taken.includes(key(name))) ? "" : all;
  });
  // What was shot leaves the bag, unless the reply takes it out itself.
  const removed = new Map<string, number>();
  for (const [, body] of written.matchAll(createInventoryTagRegex())) {
    const tag = parseInventoryTagBody(body ?? "");
    if (tag?.action !== "remove" && tag?.action !== "use") continue;
    // (who is none of the party counts as nobody named)
    const whose = key((tag.who && named(tag.who, round.party)?.name) || "");
    for (const item of tag.items) {
      const from = `${whose}/${key(item)}`;
      removed.set(from, (removed.get(from) ?? 0) + Math.max(1, tag.count ?? 1));
    }
  }
  for (const { who, item, count, held: most } of shot.values()) {
    const names = [`${key(who)}/${key(item)}`, `/${key(item)}`];
    // (each arrow it took out is one of somebody's: what is left over counts for the next archer)
    let short = Math.min(count, most);
    for (const name of names) {
      const taken = Math.min(short, removed.get(name) ?? 0);
      short -= taken;
      removed.set(name, (removed.get(name) ?? 0) - taken);
    }
    if (short > 0) written += `\n[inventory: action="remove" item="${item}" count="${short}" who="${quoted(who)}"]`;
  }
  // Whoever the reply names as new joins the foes who still stand.
  const joined = [...written.matchAll(/\[foes:([^\]]*)\]/giu)]
    .flatMap(([, list]) => list!.split(";"))
    .map((name) => name.trim())
    .filter((name) => {
      const last = words(toldFoeKind(name)).at(-1);
      return !!last && ![...kinds].some((kind) => last === kind || last === `${kind}s`);
    });
  written = written.replace(/\[(?:foes|foe_state):[^\]]*\]/giu, "");
  const raised = round.party.filter(({ id, name }) => saved.has(id) || healed.has(key(name))).map(({ name }) => name);
  const items = [...drawn.values()].map(({ stack, name, counts, more, from, by }): RulesetFightItemChange => {
    const now = Math.max(0, from - by);
    return { stack, name, taken: 0, ...(counts === "usesLeft" ? { usesLeft: { [more!]: now } } : { [counts]: now }) };
  });
  const shown: GameFightRound = {
    lines,
    // (once the story has ended the fight, whoever still stood has left it)
    foes: round.foes.map((foe) => ({
      name: foe.name,
      left: ended && !lost ? 0 : (left.get(foe.id) ?? 0),
      max: foe.max,
    })),
  };
  if (ended || (!up.length && !joined.length)) {
    // What was put on somebody for the fight is over with it.
    for (const [who, items] of passing)
      for (const item of items.filter((one) => !toldMemory(one))) {
        const [field, value] = item.split(": ");
        sheet.push(
          value
            ? `[sheet: who="${quoted(who)}" op="note" field="${quoted(field!)}" value=""]`
            : `[sheet: who="${quoted(who)}" op="condition" condition="${quoted(passingLabel(item))}" state="off"]`,
        );
      }
    return {
      content: ended ? written.trim() : `${written.trim()}\n[state: exploration]`,
      sheet: sheet.join(" "),
      over: true,
      raised,
      items,
      shown,
    };
  }
  // A round is over for what lasts so many of them, and what one attack uses up is used up.
  for (const [who, items] of passing)
    passing.set(
      who,
      items.flatMap((item) => {
        const label = passingLabel(item);
        if (toldMemory(item) || item.includes(": ")) return [item];
        const used = item.endsWith(ATTACK_ENDS) && attacked.has(who) && !started.has(`${who}/${label}`);
        const next = used ? [] : heldLater(item.replace(ATTACK_ENDS, ""));
        if (!next.length)
          sheet.push(`[sheet: who="${quoted(who)}" op="condition" condition="${quoted(label)}" state="off"]`);
        return next.map((one) => (item.endsWith(ATTACK_ENDS) ? `${one}${ATTACK_ENDS}` : one));
      }),
    );
  const list = [
    ...up.map((foe) => {
      const now = left.get(foe.id)!;
      return now < foe.max
        ? `${foe.name} (${now} of ${foe.max} health left)`
        : `${foe.name} (${foe.max} of ${foe.max} health left)`;
    }),
    ...joined,
  ];
  const heldNow = [
    ...up.flatMap((foe) => {
      const items = [
        ...[...(held.get(foe.id) ?? []), ...(out.has(foe.id) ? [] : (foe.gets ?? []))].flatMap(heldLater).map(quoted),
        ...(foe.memory ?? []),
      ];
      return items.length ? [`${foe.name} = ${items.join(", ")}`] : [];
    }),
    ...[...passing].flatMap(([who, items]) => (items.length ? [`${who} = ${items.join(", ")}`] : [])),
  ];
  shown.lasting = heldNow.flatMap((entry) => {
    const [name, list] = [entry.slice(0, entry.indexOf(" = ")), entry.slice(entry.indexOf(" = ") + 3)];
    const items = list.split(", ").flatMap((item) => {
      // (how often something was done is the Engine's own count)
      return toldMemory(item)
        ? []
        : [item.replace(/ for (\d+) rounds/u, (said, rounds) => (Number(rounds) > COUNTED ? "" : said))];
    });
    return items.length ? [{ name, items }] : [];
  });
  const state = heldNow.length ? ` [foe_state: ${heldNow.join("; ")}]` : "";
  return {
    content: `${written.trim()}\n[foes: ${list.join("; ")}]${state}`,
    sheet: sheet.join(" "),
    over: false,
    raised,
    items,
    shown,
  };
}
