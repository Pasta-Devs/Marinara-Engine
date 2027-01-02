// An attack rolled in the story (a Narrated fight, a shot from ambush) is a check named after the weapon. The sheet knows
// what the attacker adds to it, by the same reading a fight on numbers uses, so the story's rolls and a battle's agree.
import {
  createInventoryTagRegex,
  createRulesetEncounter,
  marinaraRandom,
  parseInventoryTagBody,
  type RulesetCatalogEntriesById,
  type RulesetCombatAction,
  type RulesetDefinition,
  rulesetHeldReady,
  type RulesetLiveState,
  type RulesetSheetBuild,
  type RulesetSheetItem,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";

export interface RulesetSheetAttack {
  label: string;
  toHit: number;
  ranged: boolean;
  /** "1d8+3 piercing". */
  damage: string;
  /** What each shot takes from the bag. A weapon with a magazine keeps count of it itself. */
  ammo?: { tag: string; per: number };
  /** One action buys this many of it: Extra Attack. */
  strikes?: number;
  /** A spell or another ability of the sheet, rolled to hit like a weapon. */
  spell?: true;
}

function damageText(damage: RulesetCombatAction["damage"]): string {
  if (!damage) return "";
  const dice = damage.count > 0 && damage.sides > 0 ? `${damage.count}d${damage.sides}` : "";
  const flat = damage.flat ? `${damage.flat > 0 && dice ? "+" : ""}${damage.flat}` : dice ? "" : "0";
  return `${dice}${flat}${damage.type ? ` ${damage.type}` : ""}`;
}

/** How a ruleset's attack dice are read: "over" adds a bonus to reach the target's defense. Null where an attack is
 *  anything else. */
export function rulesetAttackDice(definition: RulesetDefinition): "over" | null {
  if (!definition.combat) return null;
  if (definition.resolution.kind === "dice-sum") return "over";
  const roll = definition.resolution.kind === "roll-against" ? definition.combat.attackRoll : undefined;
  return roll?.dice ? "over" : null;
}

/** A weapon in the pack is one drawn in the story: a shortbow not in hand was rolled without its bonus. It is drawn as it is used where that can be done, so that it counts as in hand for itself
 *  only: two handaxes in the pack took a duelist's bonus off the longsword. */
export const weaponsDrawn = (
  definition: RulesetDefinition,
  items: readonly RulesetSheetItem[] | undefined,
): RulesetSheetItem[] | undefined =>
  items?.map((held, index) => {
    if (!held.item.attack || held.worn) return held;
    const drawn = { ...held, drawOnUse: true as const };
    const around = items.map((one, at) => (at === index ? drawn : one));
    if (rulesetHeldReady(definition, around, index)) return drawn;
    // (a bow beside a shield: in hand all the same, and no second weapon for what counts them)
    return { ...held, worn: true, item: { ...held.item, category: "drawn" } };
  });

/** What somebody can attack with, off their sheet and what they hold, and their defense. Null for a ruleset whose attacks
 *  are no roll of dice added up. */
export function rulesetSheetAttacks(
  definition: RulesetDefinition,
  who: { name: string; build: RulesetSheetBuild; items?: readonly RulesetSheetItem[]; live?: RulesetLiveState },
  /** The entries its rows came from, for the attacks its spells make. */
  catalogs?: RulesetCatalogEntriesById,
): { defense: number; attacks: RulesetSheetAttack[] } | null {
  if (!rulesetAttackDice(definition)) return null;
  try {
    const items = weaponsDrawn(definition, who.items);
    const [fighter] = createRulesetEncounter({
      definition,
      seed: 1,
      // Nothing here is rolled for real: who goes first does not matter.
      roller: () => 1,
      combatants: [
        {
          id: "who",
          name: who.name,
          side: "party",
          build: who.build,
          ...(who.live ? { live: who.live } : {}),
          ...(items ? { items } : {}),
          ...(catalogs ? { catalogs } : {}),
        },
      ],
    }).combatants;
    if (!fighter) return null;
    const attacks = fighter.actions.flatMap((action): RulesetSheetAttack[] =>
      // (its own spells only: what a condition would grant it cannot do now)
      (action.kind === "attack" || (action.kind === "ability" && action.id.startsWith("ability:"))) &&
      action.toHit !== undefined &&
      action.targets.side === "enemy"
        ? [
            {
              label: action.label,
              toHit: action.toHit,
              ranged: typeof action.range === "number" ? action.range > 0 : !!action.range,
              damage: damageText(action.damage),
              ...(action.strikes && action.strikes > 1 ? { strikes: action.strikes } : {}),
              ...(action.kind === "ability" ? { spell: true as const } : {}),
              ...(action.ammo && !action.clip
                ? { ammo: { tag: action.ammo.tag, per: action.shots ?? action.ammo.per } }
                : {}),
            },
          ]
        : [],
    );
    return { defense: fighter.defense, attacks };
  } catch (error) {
    logger.warn(error, "[game/ruleset] The attacks of %s could not be read off the sheet", who.name);
    return null;
  }
}

/** What a reply takes from the party's bags with its own [inventory: action="remove"] or "use" tags. */
function gameToldRemovals(content: string): Array<{ name: string; count: number; who?: string }> {
  return [...content.matchAll(createInventoryTagRegex())].flatMap((match) => {
    const tag = parseInventoryTagBody(match[1] ?? "");
    if (tag?.action !== "remove" && tag?.action !== "use") return [];
    return tag.items.map((name) => ({ name, count: tag.count, ...(tag.who ? { who: tag.who } : {}) }));
  });
}

/** The tags that take what the story's shots used out of the shooters' bags: twenty arrows stayed twenty through a whole
 *  told fight. Plain ammunition goes first, and what the reply removes itself is left
 *  to it. */
export function rulesetShotTags(
  shots: ReadonlyArray<{ who: string; attack: RulesetSheetAttack; items: readonly RulesetSheetItem[] }>,
  content: string,
): string {
  // Each arrow the reply takes out is one of its shooter's, or of anybody's where it names none of them.
  const taken = new Map<string, number>();
  for (const { name, count, who } of gameToldRemovals(content)) {
    const shooter = who && shots.find((shot) => shot.who.toLowerCase() === who.trim().toLowerCase())?.who;
    const key = JSON.stringify([shooter || "", name.toLowerCase()]);
    taken.set(key, (taken.get(key) ?? 0) + Math.max(1, count));
  }
  const used = new Map<string, { who: string; item: string; count: number }>();
  for (const { who, attack, items } of shots) {
    if (!attack.ammo) continue;
    const carried = items.filter((held) => held.quantity > 0 && held.item.tags?.includes(attack.ammo!.tag));
    const stack = carried.find((held) => !held.item.ammoRider) ?? carried[0];
    const item = stack?.name?.replace(/["[\]]/gu, "");
    if (!stack || !item) continue;
    const key = JSON.stringify([who, item]);
    const count = Math.min(stack.quantity, (used.get(key)?.count ?? 0) + attack.ammo.per);
    used.set(key, { who, item, count });
  }
  return [...used.values()]
    .map((one) => {
      let { count } = one;
      for (const who of [one.who, ""]) {
        const key = JSON.stringify([who, one.item.toLowerCase()]);
        const told = Math.min(count, taken.get(key) ?? 0);
        count -= told;
        taken.set(key, (taken.get(key) ?? 0) - told);
      }
      return { ...one, count };
    })
    .filter(({ count }) => count > 0)
    .map(
      ({ who, item, count }) =>
        `\n[inventory: action="remove" item="${item}" count="${count}" who="${who.replace(/["[\]]/gu, "")}"]`,
    )
    .join("");
}

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
/** Words around a weapon's name that say it is an attack and nothing more. */
const AROUND = new Set([
  "attack",
  "attacks",
  "roll",
  "to",
  "hit",
  "with",
  "the",
  "a",
  "an",
  "strike",
  "shot",
  "weapon",
  "melee",
  "ranged",
  "spell",
]);

/** The attack a check means: the weapon it names ("Longbow attack"), or the best of the kind where it names none
 *  ("ranged attack"). Undefined where the check is no attack. */
export function rulesetAttackNamed(
  asked: string,
  attacks: readonly RulesetSheetAttack[],
): RulesetSheetAttack | undefined {
  const said = words(asked);
  const name = said.filter((word) => !AROUND.has(word));
  const best = (of: readonly RulesetSheetAttack[]) => [...of].sort((a, b) => b.toHit - a.toHit)[0];
  if (name.length)
    return best(
      attacks.filter((one) => {
        const label = words(one.label);
        return name.every((word) => label.includes(word));
      }),
    );
  if (!said.some((word) => ["attack", "attacks", "strike", "shot", "hit"].includes(word))) return undefined;
  // (a spell is cast only where it is named, or a spell attack is asked for)
  attacks = attacks.filter((one) => !!one.spell === said.includes("spell"));
  const ranged = said.includes("ranged") || said.includes("shot") ? true : said.includes("melee") ? false : undefined;
  return best(ranged === undefined ? attacks : attacks.filter((one) => one.ranged === ranged));
}

/** One throw of a damage told in words, "1d8+3 piercing": at least 1. */
export function damageThrown(damage: string, random: () => number): number {
  let total = 0;
  for (const [, count, sides, flat] of damage.matchAll(/(\d+)d(\d+)|([+-]\s*\d+)(?!\d*d)/gu))
    if (flat) total += Number(flat.replace(/\s+/gu, ""));
    else for (let die = 0; die < Number(count); die++) total += 1 + Math.floor(random() * Number(sides));
  return Math.max(1, total);
}

/** What a critical hit does, thrown too: a natural 20 did the damage of any other hit. */
export function criticalDamage(
  definition: RulesetDefinition,
  damage: string,
  random: () => number,
): number | undefined {
  const rule = definition.combat?.attackRoll?.critical ?? "none";
  if (rule === "none") return undefined;
  if (rule === "double-total") return damageThrown(damage, random) * 2;
  const more = [...damage.matchAll(/(\d+)d(\d+)/gu)].reduce(
    (sum, [dice, count, sides]) =>
      sum + (rule === "max-dice" ? Number(count) * Number(sides) : damageThrown(dice, random)),
    0,
  );
  return damageThrown(damage, random) + more;
}

/** The page of a told fight its dice belong to: the same page always throws the same. */
export interface ToldFightPage {
  round: number;
  page: string;
}

/** What a reply's checks need to roll the party's attacks of a told fight as its prompt listed them. */
export interface ToldFightAttacks extends ToldFightPage {
  catalogs: RulesetCatalogEntriesById;
  /** Attacks made so far in this reply, by attacker and weapon. */
  made: Map<string, number>;
}

/** The damage of an attack just rolled: "8 slashing (1d8+3)", by the numbers its prompt named. Every attack uses its
 *  number up, a miss too: the Game Master writes each one's outcomes before anybody knows which of them hit. */
export function toldHitDamage(
  definition: RulesetDefinition,
  fight: ToldFightAttacks,
  who: string,
  attack: Pick<RulesetSheetAttack, "label" | "damage">,
  outcome: { success: boolean; criticalSuccess: boolean },
): string | undefined {
  const thrown = toldHitsThrown(definition, fight, who, attack);
  if (!thrown) return undefined;
  const key = JSON.stringify([who.trim().toLowerCase(), attack.label]);
  const made = fight.made.get(key) ?? 0;
  fight.made.set(key, made + 1);
  if (!outcome.success) return undefined;
  const total = (outcome.criticalSuccess ? thrown.critical : undefined) ?? thrown.hits[made];
  const [, dice = "", kind = ""] = /^(\S+)\s*(.*)$/u.exec(attack.damage) ?? [];
  return total === undefined ? attack.damage : `${total}${kind ? ` ${kind}` : ""} (${dice})`;
}

/** How many attacks with one weapon have their damage thrown beforehand. */
const HITS = 3;

/** What the party's hits with one attack do in the next reply, thrown beforehand. Null where it has no dice. */
export function toldHitsThrown(
  definition: RulesetDefinition,
  fight: ToldFightPage,
  who: string,
  attack: Pick<RulesetSheetAttack, "label" | "damage">,
): { hits: number[]; critical?: number } | null {
  if (!/\dd\d/u.test(attack.damage)) return null;
  const random = marinaraRandom(`hits:${fight.round}:${fight.page.length}:${who.trim().toLowerCase()}:${attack.label}`);
  const hits = Array.from({ length: HITS }, () => damageThrown(attack.damage, random));
  const critical = criticalDamage(definition, attack.damage, random);
  return { hits, ...(critical === undefined ? {} : { critical }) };
}
