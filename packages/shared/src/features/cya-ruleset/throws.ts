// One throw in a Choose Your Action fight, by whatever dice the ruleset rolls, and how two of them are held against
// each other. The dice are the ruleset's own check rollers: a fight never has rules of its own for a natural 20, a
// fumble or a dark die.
import type { RulesetDefinition } from "../../schemas/ruleset.schema.js";
import type { SkillCheckResult } from "../../types/game.js";
import type { CyaRoll, CyaRollWhy } from "../cya-combat/types.js";
import {
  applyRulesetCheckOutcome,
  rollAgainstCheck,
  rollDiceHighestCheck,
  rollDicePoolCheck,
  rollDiceSumCheck,
  rulesetDefinitionForCheck,
  type RulesetCheckRoll,
} from "../rulesets/sheet-math.js";

export interface CyaThrow {
  label: string;
  rolls: number[];
  /** What the faces are worth, where that is not their number. */
  faces?: number[];
  dice: string;
  total: number;
  /** The number it is read against: the sheet's own for a roll under it, a difficulty otherwise. */
  dc: number;
  modifier: number;
  /** A success needs the number divided by this (a shot at long range). */
  divide: number;
  criticalSuccess: boolean;
  criticalFailure: boolean;
  success: boolean;
  outcome?: string;
  dark: number;
  darkHighest?: boolean;
  complication?: boolean;
  /** How many dice showed exactly the target, where the ruleset names that. */
  exact?: number;
  /** Extra dice it was thrown with, for a throw made again. */
  extra: number;
  /** Something was paid to better it: luck, a point, another try. */
  bought?: true;
  notes: string[];
  why?: CyaRollWhy[];
  /** The ruleset's own way to roll this check (`resolution.overrides`), by its place in the list. */
  over?: number;
}

export interface CyaThrowInput {
  label: string;
  value: number;
  /** Bonus and penalty dice, as the ruleset has them. */
  dice?: number;
  bonus?: number;
  dark?: number;
  dc?: number;
  divide?: number;
  isSave?: boolean;
  over?: number;
}

/** The rules a check is thrown and read by: the ruleset's, or those of the override it rolls with. */
export function cyaRulesOf(definition: RulesetDefinition, of: { over?: number } | undefined): RulesetDefinition {
  const over = of?.over === undefined ? undefined : definition.resolution.overrides?.[of.over];
  return over ? rulesetDefinitionForCheck(definition, over) : definition;
}

/** Whether a low roll is the good one. */
export const rollsUnder = (definition: RulesetDefinition) =>
  definition.resolution.kind === "roll-against" && definition.resolution.against === "at-most";

/** Whether a check lands at its number or over it, so that the lower number is the better one to have. */
export const rollsOver = (definition: RulesetDefinition) =>
  definition.resolution.kind === "roll-against" && definition.resolution.against === "at-least";

/** The first number of the ladder, for a throw nothing else says one for. */
function usual(definition: RulesetDefinition): number {
  const { resolution } = definition;
  const step = "difficultyLadder" in resolution ? resolution.difficultyLadder?.[0] : undefined;
  const dc = (step as { dc?: number; successes?: number } | undefined)?.dc;
  return dc ?? (step as { successes?: number } | undefined)?.successes ?? (resolution.kind === "dice-pool" ? 1 : 0);
}

export function throwCya(ruleset: RulesetDefinition, input: CyaThrowInput, roll: (sides: number) => number): CyaThrow {
  const definition = cyaRulesOf(ruleset, input);
  const { resolution } = definition;
  const { value, dice = 0, dark = 0, divide = 1, isSave = false } = input;
  // What helps a throw that must reach its number lowers the number.
  const bonus = rollsOver(definition) ? -(input.bonus ?? 0) : (input.bonus ?? 0);
  const against = resolution.kind === "roll-against";
  const dc = input.dc ?? (against ? 0 : usual(definition));
  let made: RulesetCheckRoll & { darkHighest?: boolean; dark?: number; complication?: boolean; exact?: number };
  let read = dc;
  if (resolution.kind === "roll-against") {
    const one = rollAgainstCheck(definition, { modifier: value, dc: dc + bonus, isSave, tens: dice }, roll);
    made = one;
    read = one.target;
  } else if (resolution.kind === "dice-highest")
    // What the rules of a fight give or take is no Game Master's `bonus=`: a die off counts where the ruleset lets a
    // check only gain dice ("2 Dark" on the button, a light die thrown as well).
    made = rollDiceHighestCheck(definition, { modifier: value + bonus + dice, dc, isSave, dark }, roll);
  else if (resolution.kind === "dice-pool")
    made = rollDicePoolCheck(definition, { modifier: value + bonus + dice, required: dc, isSave }, roll);
  else
    made = rollDiceSumCheck(
      definition,
      { modifier: value + bonus, dc, isSave, advantage: dice > 0, disadvantage: dice < 0 },
      roll,
    );
  const thrown: CyaThrow = {
    label: input.label,
    rolls: made.rolls,
    ...(made.faces ? { faces: made.faces } : {}),
    dice: made.dice,
    total: made.total,
    dc: read,
    modifier: value + bonus,
    divide,
    criticalSuccess: made.criticalSuccess,
    criticalFailure: made.criticalFailure,
    success: made.success,
    ...(made.outcome ? { outcome: made.outcome } : {}),
    dark: made.dark ?? 0,
    ...(made.darkHighest ? { darkHighest: true } : {}),
    ...(made.complication ? { complication: true } : {}),
    ...(made.exact ? { exact: made.exact } : {}),
    extra: dice,
    notes: [],
    ...(input.over === undefined ? {} : { over: input.over }),
  };
  if (divide > 1 && !thrown.criticalSuccess && thrown.total * divide > thrown.dc) thrown.success = false;
  return thrown;
}

/** The same dice read again: against another number, or with something added. */
export function readCyaThrow(
  ruleset: RulesetDefinition,
  thrown: CyaThrow,
  change: { dc?: number; add?: number },
): CyaThrow {
  const definition = cyaRulesOf(ruleset, thrown);
  const under = rollsUnder(definition);
  const add = change.add ?? 0;
  const dc = change.dc ?? thrown.dc;
  // Under a number, what is added is taken off the roll: the number, and half of it, stay what they are.
  const total = under ? Math.max(1, thrown.total - add) : thrown.total + add;
  const margin = under ? dc - total : total - dc;
  // A throw that was the best or the worst there is stays that, whatever it is held against.
  const forced = thrown.criticalFailure
    ? ("worst" as const)
    : thrown.criticalSuccess && definition.resolution.kind !== "dice-sum"
      ? ("best" as const)
      : undefined;
  const plain = {
    ...thrown,
    total,
    dc,
    modifier: thrown.modifier + (definition.resolution.kind === "roll-against" ? 0 : add),
    success: forced ? forced === "best" : margin >= 0,
    usedRoll: total,
    rollMode: "normal" as const,
  };
  const again = applyRulesetCheckOutcome(definition.resolution.outcomes, plain, {
    margin,
    total,
    fraction: total > 0 ? dc / total : Infinity,
    ...(forced && (forced === "best" || definition.resolution.kind !== "dice-sum") ? { forced } : {}),
  });
  const { usedRoll: _used, rollMode: _mode, ...rest } = again;
  return {
    ...rest,
    success: rest.success && !(rest.divide > 1 && !rest.criticalSuccess && total * rest.divide > dc),
  };
}

export const cyaBand = (
  definition: RulesetDefinition,
  thrown: Pick<CyaThrow, "outcome" | "over">,
): string | undefined =>
  cyaRulesOf(definition, thrown).resolution.outcomes?.tiers.find((tier) => tier.label === thrown.outcome)?.id;

/** Place among the bands, the best first; a success and a failure where there are none. */
export function cyaRank(definition: RulesetDefinition, thrown: CyaThrow): number {
  const { outcomes } = cyaRulesOf(definition, thrown).resolution;
  const at = outcomes?.tiers.findIndex((tier) => tier.label === thrown.outcome) ?? -1;
  return at >= 0 ? at : thrown.criticalSuccess ? 0 : thrown.success ? 1 : thrown.criticalFailure ? 3 : 2;
}

export type CyaStanding = "actor" | "target" | "tie" | "neither";
export interface CyaContest {
  stands: CyaStanding;
  margin: number;
  actor: CyaThrow;
  target?: CyaThrow;
}

/** Who has it. Totals are read against each other, so each side's band is the one its lead earns. */
export function contestCya(
  definition: RulesetDefinition,
  compare: "bands" | "totals" | "margins",
  actor: CyaThrow,
  target: CyaThrow | undefined,
  ties: "actor" | "target" | "tie",
  tieMatters: boolean,
): CyaContest {
  if (!target) {
    const rules = cyaRulesOf(definition, actor);
    const under = rollsUnder(rules);
    const margin = under ? actor.dc - actor.total : actor.total - actor.dc;
    const level = tieMatters && margin === 0 && rules.resolution.kind === "dice-sum";
    return { stands: level ? "tie" : actor.success ? "actor" : "target", margin, actor };
  }
  if (compare === "totals") {
    const one = readCyaThrow(definition, actor, { dc: target.total });
    const other = readCyaThrow(definition, target, { dc: actor.total });
    const rules = cyaRulesOf(definition, actor);
    const lead = rollsUnder(rules) ? target.total - actor.total : actor.total - target.total;
    // Read against a number, the best and the worst throw there is stay that, whatever the other side shows.
    const forced = rules.resolution.kind === "roll-against" ? cyaRank(definition, other) - cyaRank(definition, one) : 0;
    const margin = forced && Math.sign(forced) !== Math.sign(lead) ? forced : lead;
    return { stands: margin > 0 ? "actor" : margin < 0 ? "target" : ties, margin, actor: one, target: other };
  }
  const made = (one: CyaThrow) => (rollsUnder(cyaRulesOf(definition, one)) ? one.dc - one.total : one.total - one.dc);
  const by =
    compare === "margins" && actor.success && target.success
      ? made(actor) - made(target)
      : cyaRank(definition, target) - cyaRank(definition, actor);
  const stands: CyaStanding =
    !actor.success && !target.success
      ? "neither"
      : !target.success
        ? "actor"
        : !actor.success
          ? "target"
          : by > 0
            ? "actor"
            : by < 0
              ? "target"
              : ties;
  return { stands, margin: by, actor, target };
}

export function cyaRollCard(ruleset: RulesetDefinition, who: string, thrown: CyaThrow, good: boolean): CyaRoll {
  const definition = cyaRulesOf(ruleset, thrown);
  return {
    who,
    label: thrown.label,
    dice: thrown.faces ? `${thrown.rolls.length}dF` : thrown.dice,
    faces: thrown.faces ? thrown.rolls.map((face) => thrown.faces![face - 1] ?? face) : thrown.rolls,
    total: thrown.total,
    ...(definition.resolution.kind === "dice-highest"
      ? {}
      : { against: thrown.divide > 1 ? Math.floor(thrown.dc / thrown.divide) : thrown.dc }),
    ...(thrown.outcome ? { result: thrown.outcome } : {}),
    // A plain success where a better one was needed is none, though the rules' name for it says so.
    ...(thrown.divide > 1 && !thrown.success && !thrown.criticalFailure && thrown.total <= thrown.dc
      ? { short: true }
      : {}),
    good,
    ...(thrown.dark ? { dark: thrown.dark } : {}),
    ...(thrown.notes.length ? { note: thrown.notes.join(", ") } : {}),
    ...(thrown.why?.length ? { why: thrown.why } : {}),
  };
}

/** A throw as the rules for marks and counters read a check. */
export const cyaAsCheck = (thrown: CyaThrow): SkillCheckResult =>
  ({
    skill: thrown.label,
    rolls: thrown.rolls,
    total: thrown.total,
    dc: thrown.dc,
    modifier: thrown.modifier,
    success: thrown.success,
    criticalSuccess: thrown.criticalSuccess,
    criticalFailure: thrown.criticalFailure,
    ...(thrown.outcome ? { outcome: thrown.outcome } : {}),
    ...(thrown.darkHighest ? { darkHighest: true } : {}),
    ...(thrown.complication ? { complication: true } : {}),
    ...(thrown.exact ? { exact: thrown.exact } : {}),
  }) as unknown as SkillCheckResult;

/** What is added to a roll or taken off it, as the dice are spoken of: "−1d + 1 Dark". */
export function cyaLeanWords(
  definition: RulesetDefinition,
  lean: { bonus?: number; dice?: number; dark?: number },
): string {
  const { resolution } = definition;
  const dark = resolution.kind === "dice-highest" ? (resolution.dark?.label ?? "") : "";
  const signed = (by: number, unit = "") => `${by > 0 ? "+" : "−"}${Math.abs(by)}${unit}`;
  return [
    lean.bonus ? signed(lean.bonus) : "",
    lean.dice ? signed(lean.dice, "d") : "",
    lean.dark ? `+${lean.dark} ${dark}`.trim() : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/** Whether no throw could ever do it: a number to roll under that lies below what the dice show at their lowest. */
export const cyaHopeless = (definition: RulesetDefinition, value: number): boolean =>
  definition.resolution.kind === "roll-against" &&
  rollsUnder(definition) &&
  Math.floor(value) < definition.resolution.dice.count;

/** The lowest face that does it alone, where the best die of a throw is all that is read. */
const doneBy = new WeakMap<RulesetDefinition, number | null>();
function faceThatDoes(definition: RulesetDefinition): number | null {
  const known = doneBy.get(definition);
  if (known !== undefined) return known;
  const { resolution } = definition;
  let least: number | null = null;
  if (resolution.kind === "dice-highest" && resolution.keep === 1 && resolution.dark?.outcome !== "light")
    for (let face = resolution.die.sides; face > 0; face--)
      if (throwCya(definition, { label: "", value: 1 }, () => face).success) least = face;
      else break;
  doneBy.set(definition, least);
  return least;
}

/** How likely a number is, in the words its dice are spoken of. */
export function cyaChance(definition: RulesetDefinition, value: number, dice = 0, divide = 1, dark = 0): string {
  const { resolution } = definition;
  const beside = dice ? ` ${dice > 0 ? "+" : "−"}${Math.abs(dice)}d` : "";
  if (resolution.kind === "roll-against") {
    const target = Math.floor(value / divide);
    if (resolution.dice.sides !== 100 || resolution.dice.count !== 1) return `${target}${beside}`;
    // A number to reach is no chance yet: what lies at it and over it is.
    return `${rollsOver(definition) ? Math.min(100, Math.max(0, 101 - target)) : target}%${beside}`;
  }
  if (resolution.kind === "dice-highest") {
    const { sides } = resolution.die;
    // (as many as the roller would throw)
    const light = Math.min(resolution.pool.max, Math.max(0, resolution.pool.min, Math.round(value + dice)));
    const name = resolution.dark?.label ?? "";
    const worst = !light && !dark && resolution.zeroDice === "lowest-of-two";
    // Dice alone say little to somebody new to them, and here nothing of the other side's is in it.
    const least = faceThatDoes(definition);
    const each = least ? (sides - least + 1) / sides : 0;
    const does = worst ? each ** 2 : 1 - (1 - each) ** (light + Math.min(dark, resolution.dark?.max ?? 0));
    const thrown = worst
      ? `worst:2d${sides}`
      : !light && dark
        ? `${dark} ${name}`.trim()
        : `${light}d${sides}${dark ? ` + ${dark} ${name}`.trimEnd() : ""}`;
    return least ? `${thrown} (${Math.round(does * 100)}%)` : thrown;
  }
  if (resolution.kind === "dice-pool")
    return `${Math.min(resolution.pool.max, Math.max(0, resolution.pool.min, Math.round(value + dice)))}d`;
  return `${value < 0 ? "−" : "+"}${Math.abs(value)}${beside}`;
}
