// One round of a fight the Game Master tells, thrown by the Engine before the telling. What each of the party could do and
// what each foe does next is played out beside the story by the fight engine, on the sheets as they stand. The Game Master
// tells it and names what the party did with [act: ...]; the Engine then writes the wounds, what it cost and the foes'
// health. Left to the Game Master, half of a fight's numbers were wrong or made up (Sonnet D&D playtests, 2026-12-29).
import {
  createInventoryTagRegex,
  parseInventoryTagBody,
  applyRulesetCombatChoice,
  marinaraRandom,
  readRulesetLive,
  RULESET_ENGINE_SPENDS_OPTION,
  RULESET_PASS_OPTION,
  rulesetCombatHealth,
  rulesetCombatOptions,
  rulesetCombatStanding,
  rulesetOptionTargets,
  rulesetWindowOptions,
  serializeResolvedSkillCheckTag,
  withRulesetPlanMemo,
  type RulesetCombatant,
  type RulesetCombatChoice,
  type RulesetCombatEvent,
  type RulesetCombatOption,
  type RulesetDefinition,
  type RulesetEncounterState,
  type RulesetLiveState,
  type SkillCheckResult,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import type { CombatDirectorState } from "./combat-director.service.js";
import { pickRulesetChoice, rankRulesetChoices } from "./ruleset-combat-director.service.js";

/** How many actions of each party member are thrown, and how often an attack is. */
const ACTIONS = 14;
const ATTACKS = 3;
/** Most things one foe does in its turn. */
const FOE_ACTS = 4;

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
}

export interface ToldThrow {
  at: Map<string, ToldEffect>;
  /** What it cost, and did to whoever did it. */
  own: string[];
}

export interface ToldAction {
  label: string;
  side: "foe" | "friend" | "self";
  /** At how many at once. */
  most: number;
  bonus?: true;
  /** Attacks one use of it makes. */
  strikes: number;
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
    does: string[];
    effects: Array<{ member: string; sheet: string[] }>;
  }>;
  party: Array<{ id: string; name: string; down: boolean; actions: ToldAction[] }>;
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
  return stack?.name
    ? { shoots: { item: quoted(stack.name), per: action?.shots ?? ammo.per, held: stack.quantity } }
    : {};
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
): { encounter: RulesetEncounterState; events: RulesetCombatEvent[] } {
  const events: RulesetCombatEvent[] = [];
  for (let asked = 0; encounter.window && asked < 16; asked++) {
    const { id: window, waiting, kind } = encounter.window;
    const actorId = waiting[0]!;
    const menu = rulesetWindowOptions(definition, encounter, actorId).filter(
      (option) => actorId !== player || !option.cost,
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
    encounter = step.state;
    events.push(...step.events);
  }
  return { encounter, events };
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
  const { rolls, modifier, total, pool, mode } = event.type === "contest" ? event.attacker : event;
  if (pool?.symbols || !rolls.length) return null;
  const { resolution, combat } = definition;
  const dice = combat?.attackRoll?.dice ?? (resolution.kind === "dice-sum" ? resolution.dice : undefined);
  const sides = resolution.kind === "dice-pool" ? resolution.die.sides : (dice?.sides ?? 20);
  const kept = event.type === "contest" ? total - modifier : event.kept;
  return {
    skill: [label, save].filter(Boolean).join(": "),
    who: nameOf(event.actorId),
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
    const healed = sum(heals.map((event) => (event.blocked ? 0 : event.amount)));
    const [had, has] = [conditionsOf(was), conditionsOf(now)];
    const on = [...has].filter((id) => !had.has(id) && labels.has(id));
    const off = [...had].filter((id) => !has.has(id) && labels.has(id));
    const hits = attacks.filter((event) => event.outcome !== "miss").length;
    // A hit that did no harm was turned aside: by a Shield, a parry.
    const turned = attacks.length === 1 && hits === 1 && !hurts.length;

    const kinds = [...new Set(hurts.flatMap((event) => event.pool?.kind ?? event.damageType ?? []))].join(" and ");
    const down = events.some(
      (event) => (event.type === "down" || event.type === "defeated") && event.actorId === was.id,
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
      dealt || hurts.length ? `${dealt}${kinds ? ` ${kinds}` : ""}` : "",
      healed ? `heals ${healed}` : "",
      ...on.map((id) => `now ${labels.get(id)}`),
      down ? "falls" : "",
      steadied(definition, was, now) ? "now stable and no longer dying" : "",
    ].filter(Boolean);
    const card = cards.get(was.id);
    // What lasts no longer than this round is told, and never kept on the sheet.
    const brief = new Set(
      now.tracked.flatMap(({ condition, rounds }) => (rounds !== null && rounds <= 1 ? [condition] : [])),
    );
    const kept = on.filter((id) => !brief.has(id));
    const sheet = card ? sheetTags(definition, card, was, now, hurts, healed, kept, off, nameOf) : [];
    if (!said.length && !sheet.length) continue;
    const dealtText = hurts
      .map(
        (event) =>
          `${event.dealt}${event.damageType ? ` ${event.damageType}` : ""}${event.rolls.length && !event.pool ? ` (${event.rolls.join("+")}${event.flat ? `${event.flat > 0 ? "+" : ""}${event.flat}` : ""})` : ""}`,
      )
      .join(", ");
    found.set(was.id, {
      said: said.join(", "),
      harm: dealt - healed,
      sheet,
      ...(on.length && !card
        ? { now: on.map((id) => labels.get(id)!), ...(stopped?.(was.id, after) ? { stops: true as const } : {}) }
        : {}),
      cards: [...contests, ...attacks, ...(attacks.length ? [] : threw)].flatMap((event, at, all) => {
        const one = cardOf(definition, event, nameOf, at === all.length - 1 ? dealtText.slice(0, 80) : "");
        return one ? [one] : [];
      }),
    });
  }
  return found;
}

/** Somebody whose dying was stopped without a point of health: Spare the Dying, a healer's kit. */
const steadied = (definition: RulesetDefinition, was: RulesetCombatant, now: RulesetCombatant) =>
  definition.combat?.dying?.kind === "saves" && !!was.dying && !was.stable && !!now.stable && !now.defeated;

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
  for (const { sourceId, label, dealt, pool: counted, damageType } of hurts) {
    if (dealt <= 0) continue;
    const from = `from="${quoted(`${sourceId ? nameOf(sourceId) : "The fight"}: ${label ?? damageType ?? "a blow"}`)}"`;
    if (poolLabel) tags.push(`[sheet: ${who} op="damage" pool="${poolLabel}" amount="${dealt}" ${from}]`);
    else if (trackLabel)
      tags.push(
        counted?.kind
          ? `[sheet: ${who} op="damage" track="${trackLabel}" kind="${counted.kind}" amount="${dealt}" ${from}]`
          : `[sheet: ${who} op="track" track="${trackLabel}" by="+${dealt}"]`,
      );
  }
  if (healed && poolLabel) tags.push(`[sheet: ${who} op="restore" pool="${poolLabel}" amount="${healed}"]`);
  else if (healed && track) {
    const marks = (one: RulesetCombatant) =>
      (one.sheet?.live as RulesetLiveState | undefined)?.wounds?.[track]?.marks ?? [];
    for (const kind of new Set(marks(was))) {
      const less =
        marks(was).filter((mark) => mark === kind).length - marks(now).filter((mark) => mark === kind).length;
      if (kind && less > 0)
        tags.push(`[sheet: ${who} op="damage" track="${trackLabel}" kind="${kind}" amount="${-less}"]`);
    }
  }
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

const costText = (cost: RulesetCombatOption["cost"]) =>
  [cost ?? []]
    .flat()
    .map((one) => `${one.amount} ${one.unit ?? one.label}`)
    .join(", ");

/** Whether an option is something the party does to somebody, which the list throws. */
const tellable = (option: RulesetCombatOption) =>
  // ("block" is an action off a creature's stat block)
  (option.kind === "attack" || option.kind === "ability" || option.kind === "block" || option.kind === "contest") &&
  !option.futile;

/** What is listed first where a sheet has more than fits: blows, then what is aimed at foes, at friends, at oneself. */
const listedAt = ({ kind, targets: { side } }: RulesetCombatOption) =>
  kind === "attack" ? 0 : side === "self" ? 4 : kind === "contest" ? 3 : side === "ally" ? 2 : 1;

/** The round thrown: what the party's actions would do, and what the foes do. */
export async function throwToldRound(input: {
  definition: RulesetDefinition;
  state: CombatDirectorState;
  encounter: RulesetEncounterState;
  cards: ReadonlyMap<string, Card>;
  /** The player's own character, by id. */
  player?: string;
  /** Each foe's health as the story has counted it, and what still holds it, by id. */
  counted?: ReadonlyMap<string, { value: number; max: number; held: string[] }>;
  /** What the player just wrote: actions it names come first. */
  asked?: string;
  seed: string;
}): Promise<ToldRound> {
  const { definition, state, cards, player, seed } = input;
  const base = input.encounter;
  const rollerOf = (what: string) => {
    const random = marinaraRandom(`${seed}:${what}`);
    return (sides: number) => 1 + Math.floor(random() * sides);
  };
  const turnOf = (encounter: RulesetEncounterState, id: string) => ({
    ...encounter,
    turn: Math.max(0, encounter.order.indexOf(id)),
  });
  const play = (from: RulesetEncounterState, choice: RulesetCombatChoice, what: string) => {
    const roller = rollerOf(what);
    const step = applyRulesetCombatChoice(definition, from, choice, roller);
    if (step.events.some((event) => event.type === "refused")) return null;
    const rest = answered(definition, state, step.state, roller, player);
    return { encounter: rest.encounter, events: [...step.events, ...rest.events] };
  };
  const foes = base.combatants.filter((one) => one.side === "enemy" && rulesetCombatStanding(one));
  const stopped = (id: string, after: RulesetEncounterState) =>
    !rulesetCombatOptions(definition, turnOf(after, id), id).some(tellable);
  const asked = key(input.asked ?? "");
  const party: ToldRound["party"] = [];
  for (const one of base.combatants.filter(({ id }) => cards.has(id))) {
    {
      const down = !rulesetCombatStanding(one) || one.down;
      const from = turnOf(base, one.id);
      const seen = new Set<string>();
      // What brings a dying friend back is never cut from a long list.
      const dying = base.combatants.some((other) => cards.has(other.id) && other.down && !other.stable);
      const saves = new Set(
        one.actions.flatMap((own) =>
          dying && (own.stabilizes || own.heal || own.contest?.targetDying) ? [own.id] : [],
        ),
      );
      const options = down
        ? []
        : rulesetCombatOptions(definition, from, one.id)
            .filter((option) => tellable(option) && !seen.has(key(option.label)) && !!seen.add(key(option.label)))
            .map((option) => ({
              option,
              first: asked.includes(key(option.label)) ? -1 : saves.has(option.id) ? 0 : listedAt(option),
            }))
            .sort((a, b) => a.first - b.first)
            .map(({ option }) => option);
      const actions: ToldAction[] = [];
      for (const option of options) {
        // (other requests are served in between)
        await new Promise((resolve) => setImmediate(resolve));
        if (actions.length >= ACTIONS) break;
        const thrown = (): ToldAction[] => {
          const own = one.actions.find((action) => action.id === option.id);
          const strikes = Math.max(1, own?.strikes ?? 1);
          const may = rulesetOptionTargets(definition, from, one.id, option);
          const enemies = may.filter((id) => foes.some((foe) => foe.id === id));
          const friends = may.filter((id) => cards.has(id));
          const side = option.targets.side === "ally" ? "friend" : option.targets.side === "self" ? "self" : "foe";
          const aims = side === "self" ? [one.id] : side === "friend" ? friends : enemies;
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
          for (let nth = 0; nth < (option.kind === "attack" ? Math.min(ATTACKS, strikes + 1) : 1); nth++) {
            const at = new Map<string, ToldEffect>();
            let cost: string[] = [];
            for (const targetIds of groups) {
              const what = `${one.id}:${option.id}:${nth}${area || option.kind === "attack" ? "" : `:${targetIds[0]}`}`;
              try {
                const done = play(from, { actorId: one.id, optionId: option.id, targetIds }, what);
                if (!done) continue;
                const did = effects(definition, base, done.encounter, done.events, cards, stopped);
                for (const [id, effect] of did) if (id !== one.id && targetIds.includes(id)) at.set(id, effect);
                const self = did.get(one.id);
                if (self && targetIds.includes(one.id)) {
                  const spent = self.sheet.filter((tag) => /op="spend"/u.test(tag));
                  at.set(one.id, { ...self, sheet: self.sheet.filter((tag) => !spent.includes(tag)) });
                  cost = spent;
                } else if (self) cost = self.sheet;
              } catch (error) {
                logger.debug(error, "[game/narrated] A party member's action could not be thrown");
              }
            }
            if (at.size || cost.length) throws.push({ at, own: cost });
          }
          if (!throws.length) return [];
          return [
            {
              label: option.label,
              side,
              most: repeat ? 1 : Math.max(1, count),
              ...(option.budget && option.budget !== "action" ? { bonus: true as const } : {}),
              strikes,
              ...shotOf(own, cards.get(one.id)!.items),
              cost: costText(option.cost),
              throws,
            },
          ];
        };
        actions.push(...withRulesetPlanMemo(thrown));
      }
      party.push({ id: one.id, name: one.name, down, actions });
    }
  }

  // The foes act one after another, each seeing what the ones before it did.
  let running = base;
  let wrestled = false;
  const does = foes.map((foe) => {
    const effectsOnParty = new Map<string, string[]>();
    const said: string[] = [];
    let now = turnOf(running, foe.id);
    let struck = false;
    for (let act = 0; act < FOE_ACTS; act++) {
      const menu = rulesetCombatOptions(definition, now, foe.id).filter(
        // One foe a round wrestles or shoves: three of them grappled the same wizard and nobody struck a blow.
        (option) => tellable(option) && (option.kind !== "contest" || !wrestled),
      );
      const harms = menu.filter((option) => foe.actions.some((one) => one.id === option.id && one.damage));
      // Its last act is a blow where it has not struck yet, not one more thing to get ready with.
      const from = !struck && act === FOE_ACTS - 1 && harms.length ? harms : menu;
      const firstOf = (options: RulesetCombatOption[]) =>
        options.length
          ? rankRulesetChoices(definition, state, now, foe.id, 5, options).find(({ candidate }) =>
              tellable(candidate.action.option),
            )?.candidate.action
          : undefined;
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
      const nameOf = (id: string) => base.combatants.find((one) => one.id === id)?.name ?? id;
      const did = effects(definition, now, done.encounter, done.events, cards);
      const at = (choice.targetIds ?? []).filter((id) => id !== foe.id);
      const roll = done.events.flatMap((event) =>
        event.type === "attack" && !event.pool ? [`${event.total} against ${event.defense}`] : [],
      );
      const outcome = [...new Set([...at, ...did.keys()])]
        .filter((id) => id !== foe.id)
        .flatMap((id) =>
          did.get(id) ? [`${at.length === 1 && at[0] === id ? "" : `${nameOf(id)}: `}${did.get(id)!.said}`] : [],
        )
        .join("; ");
      said.push(
        `${option.label}${at.length ? ` at ${[...new Set(at)].map(nameOf).join(", ")}` : ""}${outcome ? `: ${outcome}` : ""}`,
      );
      for (const [id, { sheet }] of did)
        if (cards.has(id))
          effectsOnParty.set(id, [
            ...(effectsOnParty.get(id) ?? []),
            ...sheet.map((tag) =>
              roll.length === 1 ? tag.replace(/(\bfrom="[^"]*)"/u, (_, from: string) => `${from} (${roll[0]})"`) : tag,
            ),
          ]);
      now = done.encounter;
      if (now.order[now.turn] !== foe.id) break;
    }
    running = now;
    const {
      value,
      max,
      held = [],
    } = input.counted?.get(foe.id) ?? {
      ...rulesetCombatHealth(definition, definition.combat!, foe),
      held: [] as string[],
    };
    return {
      id: foe.id,
      name: foe.name,
      value,
      max,
      held,
      does: said,
      effects: [...effectsOnParty].map(([member, sheet]) => ({ member, sheet })),
    };
  });
  return { foes: does, party };
}

const ordinal = (at: number) => ["1st", "2nd", "3rd"][at] ?? `${at + 1}th`;

/** The outcomes of one throw in words, those alike together: "any foe: hit, 8 slashing". */
function throwText(at: ReadonlyMap<string, ToldEffect>, nameOf: (id: string) => string, all: number): string {
  const alike = new Map<string, string[]>();
  for (const [id, { said }] of at) if (said) alike.set(said, [...(alike.get(said) ?? []), nameOf(id)]);
  if (alike.size === 1 && all > 1 && at.size === all) return `whoever it is at: ${[...alike.keys()][0]}`;
  return [...alike].map(([said, names]) => `${names.join(", ")}: ${said}`).join(" / ");
}

/** The round as the Game Master is given it. */
export function toldRoundText(round: ToldRound): string {
  const names = new Map([...round.foes, ...round.party].map(({ id, name }) => [id, name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  const foes = round.foes.length;
  return [
    "THIS ROUND OF THE FIGHT. The Engine has already rolled all of it, and keeps every number itself. You tell the story of these results. Never roll for an attack, a spell or a save in this fight, never make up damage, and never change who was hit.",
    'THE PARTY ACTS FIRST. For each thing on this list that one of the party does in this reply, write [act: who="Name" does="Action" at="Target"] at the point where it happens, with the action as written here and a target by its name here (several: "Orc 1, Orc 2"). Tell at once how it turns out, exactly as the list says: these are no checks and have no branch blocks. The player\'s own character does only what the player wrote. Every companion who is up does something of their own. In one reply each of them takes one action, with all the attacks it has, and at most one bonus action. Write no [sheet: ...] command for what an [act: ...] costs, harms or heals: the Engine writes it.',
    ...round.party.map(
      ({ name, down, actions }) =>
        `- ${name}${down ? " is down and does nothing." : ":"}${actions
          .map((one) => {
            const said = one.throws.map(({ at }, nth) => {
              const text = throwText(at, nameOf, one.side === "foe" ? foes : 0);
              return one.throws.length > 1 ? `${ordinal(nth)} use ${text}` : text;
            });
            const about = [
              one.strikes > 1 ? `${one.strikes} attacks with one action` : "",
              one.bonus ? "bonus action" : "",
              one.cost,
              one.most > 1 ? `up to ${one.most} targets` : "",
            ].filter(Boolean);
            return `\n  - ${one.label}${about.length ? ` (${about.join("; ")})` : ""}${said.some(Boolean) ? `: ${said.join("; ")}` : ""}`;
          })
          .join("")}`,
    ),
    "THEN EVERY FOE THAT STILL STANDS ACTS, exactly like this. Tell each one, with whom it hits or misses. The Engine writes their harm on the sheets: write no damage command for it.",
    ...round.foes.map(
      ({ name, value, max, held, does }) =>
        `- ${name} (health ${value < max ? `${value} of ` : ""}${max}${held.length ? `; ${held.join(", ")}` : ""}): ${does.length ? does.join("; then ") : "holds back and does nothing"}.`,
    ),
    "Take the party's harm from a foe's health: one with none left falls in that moment, does not act, and never acts again. One with health left never dies or falls. When a foe flees, gives up or is otherwise out of the fight while it has health left, write [foe_out: its name]; it then does nothing more. The Engine writes [foes: ...] itself: write it only when somebody new joins the foes, with only the new ones in it. When no foe is left, end the fight with another [state: ...] in that same reply.",
    "Where the list gives an action no result, nothing had to be rolled: tell what it does. In the story call them what fits the scene, and never print these numbers, names with numbers, or lists.",
  ].join("\n");
}

const ACT = /\[act:([^\]]*)\]/giu;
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
  return (
    among.find((one) => asked.every((word) => words(one.name).includes(word))) ??
    among.find((one) => words(toldFoeKind(one.name)).some((word) => asked.includes(word)))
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
}

/** The reply with the round written into it: dice cards where the party acted, and the foes as they now stand. */
export function writeToldRound(round: ToldRound, content: string): ToldRoundWritten {
  const left = new Map(round.foes.map((foe) => [foe.id, foe.value]));
  const standing = () =>
    round.foes.filter((foe) => (left.get(foe.id) ?? 0) > 0).sort((a, b) => left.get(a.id)! - left.get(b.id)!);
  const sheet: string[] = [];
  const held = new Map<string, string[]>();
  const out = new Set<string>();
  const spentBy = new Map<string, Set<string>>();
  const healed = new Set<string>();
  const made = new Map<string, number>();
  const usedBy = new Set<string>();
  const shot = new Map<string, { who: string; item: string; count: number; held: number }>();
  let written = content.replace(ACT, (_, body: string) => {
    const who = named(attribute(body, "who"), round.party);
    const what = attribute(body, "does");
    const action =
      who &&
      (who.actions.find((one) => key(one.label) === key(what)) ??
        who.actions.find((one) => words(what).length && words(one.label).every((word) => words(what).includes(word))) ??
        who.actions.find((one) => words(what).length && words(what).every((word) => words(one.label).includes(word))));
    if (!who || !action || who.down) {
      logger.info("[game/narrated] An action of the story is not on its list: %s", body.trim().slice(0, 200));
      return "";
    }
    const count = `${who.id}:${action.label}`;
    const nth = made.get(count) ?? 0;
    made.set(count, nth + 1);
    const thrown = action.throws[Math.min(nth, action.throws.length - 1)]!;
    const among: ReadonlyArray<{ id: string; name: string }> = action.side === "foe" ? standing() : round.party;
    const said = attribute(body, "at")
      .split(/[,;]| and /u)
      .flatMap((name) => (name.trim() ? [named(name, among)] : []))
      .flatMap((one) => (one ? [one.id] : []));
    const fallback = action.side === "foe" ? standing()[0]?.id : who.id;
    const targets = [...new Set(said.length ? said : fallback ? [fallback] : [])].slice(0, action.most);
    const cards: string[] = [];
    // The later attacks of one action cost nothing again.
    if (action.strikes < 2 || nth % action.strikes === 0) sheet.push(...thrown.own);
    for (const tag of thrown.own) {
      const pool = attribute(tag, "pool");
      if (pool) spentBy.set(key(who.name), new Set([...(spentBy.get(key(who.name)) ?? []), key(pool)]));
    }
    usedBy.add(`${key(who.name)}/${key(action.label)}`);
    if (action.shoots) {
      const { item, per, held: most } = action.shoots;
      const from = `${who.id}/${key(item)}`;
      shot.set(from, { who: who.name, item, held: most, count: (shot.get(from)?.count ?? 0) + per });
    }
    for (const id of targets) {
      const effect = thrown.at.get(id);
      if (!effect) continue;
      if (left.has(id)) {
        left.set(id, Math.max(0, left.get(id)! - effect.harm));
        if (effect.now) held.set(id, [...new Set([...(held.get(id) ?? []), ...effect.now])]);
        if (effect.stops) out.add(id);
      } else {
        sheet.push(...effect.sheet);
        if (effect.sheet.some((tag) => /op="restore"/u.test(tag)))
          healed.add(key(round.party.find((one) => one.id === id)?.name ?? ""));
      }
      cards.push(...effect.cards.map((card) => serializeResolvedSkillCheckTag(card)));
    }
    return cards.join(" ");
  });
  // An attack the reply wrote as a check all the same counts too.
  for (const [, body] of content.matchAll(/\[skill_check:([^\]]*)\]/giu)) {
    const who = named(attribute(body!, "who"), round.party) ?? round.party[0];
    const harm = Number(/^\d+/u.exec(attribute(body!, "damage"))?.[0]);
    const foe = standing()[0];
    if (!harm || !foe || !who?.actions.some((one) => key(one.label) === key(attribute(body!, "skill")))) continue;
    left.set(foe.id, Math.max(0, left.get(foe.id)! - harm));
  }
  written = written.replace(FOE_OUT, (_, body: string) => {
    for (const name of body.split(/[;,]/u)) {
      const foe = named(name, standing());
      if (foe) left.set(foe.id, 0);
    }
    return "";
  });
  const states = [...written.matchAll(/\[state:\s*(\w+)\]/giu)].at(-1)?.[1]?.toLowerCase();
  const ended = !!states && states !== "combat";
  const up = round.foes.filter((foe) => (left.get(foe.id) ?? 0) > 0);
  if (!ended)
    for (const foe of up.filter(({ id }) => !out.has(id))) for (const one of foe.effects) sheet.push(...one.sheet);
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
  // What was shot leaves the bag, unless the reply takes it out itself.
  const removed = new Set(
    [...written.matchAll(createInventoryTagRegex())].flatMap(([, body]) => {
      const tag = parseInventoryTagBody(body ?? "");
      return tag?.action === "remove" || tag?.action === "use" ? tag.items.map(key) : [];
    }),
  );
  for (const { who, item, count, held: most } of shot.values())
    if (!removed.has(key(item)))
      written += `\n[inventory: action="remove" item="${item}" count="${Math.min(count, most)}" who="${quoted(who)}"]`;
  // Whoever the reply names as new joins the foes who still stand.
  const joined = [...written.matchAll(/\[foes:([^\]]*)\]/giu)]
    .flatMap(([, list]) => list!.split(";"))
    .map((name) => name.trim())
    .filter((name) => {
      const last = words(toldFoeKind(name)).at(-1);
      return !!last && ![...kinds].some((kind) => last === kind || last === `${kind}s`);
    });
  written = written.replace(/\[(?:foes|foe_state):[^\]]*\]/giu, "");
  if (ended) return { content: written.trim(), sheet: sheet.join(" "), over: true };
  if (!up.length && !joined.length)
    return { content: `${written.trim()}\n[state: exploration]`, sheet: sheet.join(" "), over: true };
  const list = [
    ...up.map((foe) => {
      const now = left.get(foe.id)!;
      return now < foe.max
        ? `${foe.name} (${now} of ${foe.max} health left)`
        : `${foe.name} (${foe.max} of ${foe.max} health left)`;
    }),
    ...joined,
  ];
  const heldNow = up.flatMap((foe) =>
    held.get(foe.id) ? [`${foe.name} = ${held.get(foe.id)!.map(quoted).join(", ")}`] : [],
  );
  const state = heldNow.length ? ` [foe_state: ${heldNow.join("; ")}]` : "";
  return { content: `${written.trim()}\n[foes: ${list.join("; ")}]${state}`, sheet: sheet.join(" "), over: false };
}
