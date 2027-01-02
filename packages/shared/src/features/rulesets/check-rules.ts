// What a check does to the sheet by itself and what a player may buy for it (Capability API 1.880): which rules a roll
// meets, how much each comes to, and a failed roll bought up to a success. The sheet itself is changed by its own
// commands (live-state.ts).
import type { RulesetCheckBuy, RulesetCheckMark, RulesetMarkEvent } from "../../schemas/ruleset-check-rules.schema.js";
import type { RulesetDefinition } from "../../schemas/ruleset.schema.js";
import type { SkillCheckResult } from "../../types/game.js";
import { applyRulesetCheckOutcome, rulesetKeptFace } from "./sheet-math.js";

/** What a check was, for a rule that is only for some. */
export interface RulesetCheckKind {
  type?: string;
  id?: string;
  ability?: string;
}
/** Whether a rule that is only for some checks is for this one: any it names will do, and one that names none is for all. */
export const rulesetCheckMeets = (
  rule: { skills?: string[]; saves?: string[]; abilities?: string[] },
  check: RulesetCheckKind,
): boolean => {
  if (!rule.skills && !rule.saves && !rule.abilities) return true;
  if (rule.skills && check.type === "skill" && rule.skills.includes(check.id ?? "")) return true;
  if (rule.saves && check.type === "save" && rule.saves.includes(check.id ?? "")) return true;
  return !!rule.abilities && check.type === "ability" && rule.abilities.includes(check.id ?? "");
};

/** "1/1d6", "0", "2/1d10+1": what a success and a failure cost. Null for one that cannot be read. */
export function readCheckStakes(stakes: string | undefined, failed: boolean, roll: (sides: number) => number) {
  if (!stakes) return null;
  const [kept, lost] = stakes.split("/");
  const words = (failed ? (lost ?? kept) : lost === undefined ? "0" : kept)!.trim();
  // Two numbers side by side are no amount; any other space is only for the eye.
  if (!words || /\d\s+\d/u.test(words)) return null;
  const dice = /^(?:(\d{0,2})d(\d{1,3}))?([+-]?\d{1,3})?$/iu.exec(words.replace(/\s/gu, ""));
  if (!dice) return null;
  const count = dice[2] ? Math.min(20, Number(dice[1] || 1)) : 0;
  const sides = Math.max(2, Number(dice[2] ?? 2));
  const thrown = Array.from({ length: count }, () => roll(sides)).reduce((sum, face) => sum + face, 0);
  return Math.max(0, thrown + Number(dice[3] ?? "0"));
}

/** What a finished roll marks on the roller's sheet, each with how much. */
export function rulesetCheckMarks(
  definition: RulesetDefinition,
  check: RulesetCheckKind,
  result: SkillCheckResult,
  stakes: string | undefined,
  roll: (sides: number) => number,
  /** What a counter of theirs stands at before any of it, for a mark that is held against one. */
  counter?: (track: string) => number,
): Array<{ mark: RulesetCheckMark; amount: number }> {
  const events = new Set<RulesetMarkEvent>(["always", result.success ? "success" : "failure"]);
  if (result.criticalSuccess) events.add("critical-success");
  if (result.criticalFailure) events.add("critical-failure");
  if (result.complication) events.add("complication");
  if (result.darkHighest) events.add("dark-highest");
  if (result.exact) events.add("exact");
  const band = definition.resolution.outcomes?.tiers.find((tier) => tier.label === result.outcome)?.id;
  const highest = Math.max(0, ...result.rolls);
  // Rolled once: what was lost is the same on every counter that keeps it.
  let staked: number | undefined;
  return (definition.resolution.marks ?? []).flatMap((mark) => {
    const met = mark.on.filter((event) => events.has(event));
    if (!met.length || !rulesetCheckMeets(mark, check) || (mark.bands && !(band && mark.bands.includes(band))))
      return [];
    if (mark.over !== undefined && !(counter && highest > counter(mark.over))) return [];
    if (mark.under !== undefined && !(counter && highest < counter(mark.under))) return [];
    const { amount } = mark;
    const each =
      amount === "stakes"
        ? (staked ??= readCheckStakes(stakes, !result.success, roll) ?? 0)
        : typeof amount === "number"
          ? amount
          : "lessHighest" in amount
            ? amount.lessHighest - highest
            : Array.from({ length: amount.count }, () => roll(amount.sides)).reduce(
                (sum, face) => sum + face,
                amount.flat,
              );
    const times = met.includes("exact") && met.length === 1 ? (result.exact ?? 1) : 1;
    return each * times > 0 ? [{ mark, amount: each * times }] : [];
  });
}

/** The ruleset's buys a `buy=` names, by id or label. */
export function rulesetBuysNamed(definition: RulesetDefinition, asked: string | undefined): RulesetCheckBuy[] {
  const wanted = new Set((asked ?? "").split(/[,|]/u).map((word) => word.trim().toLowerCase()));
  return (definition.resolution.buys ?? []).filter(
    (buy) => wanted.has(buy.id.toLowerCase()) || wanted.has(buy.label.toLowerCase()),
  );
}

/** What a failed roll that has been told can still be paid for with, and how much of the counter it takes: only what they
 *  can pay, and a bonus only where it is enough. */
export function rulesetLateBuys(
  definition: RulesetDefinition,
  result: SkillCheckResult,
  counters: {
    tracks: ReadonlyArray<RulesetCounter & { id: string }>;
    pools: ReadonlyArray<RulesetCounter & { key: string }>;
  },
): Array<{ buy: RulesetCheckBuy; cost: number }> {
  if (result.success || result.automatic || result.bought || result.pushed !== undefined) return [];
  const { skills, saves, abilities } = definition.sheet;
  const said = result.skill.trim().toLowerCase();
  const named = (one: { id: string; label: string }) =>
    one.id.toLowerCase() === said || one.label.toLowerCase() === said;
  const kinds = [
    ["skill", skills],
    ["save", saves],
    ["ability", abilities],
  ] as const;
  const check = kinds.flatMap(([type, list]) => {
    const found = list.find(named);
    return found ? [{ type, id: found.id }] : [];
  })[0];
  if (!check) return [];
  return (definition.resolution.buys ?? []).flatMap((buy) => {
    if (buy.dice !== undefined || !rulesetCheckMeets(buy, check)) return [];
    const times = buy.bonus === undefined ? 1 : rulesetRollBoughtUp(definition, result, buy.bonus, buy.most)?.times;
    const counter =
      buy.track !== undefined
        ? counters.tracks.find((one) => one.id === buy.track)
        : counters.pools.find((one) => one.key === buy.pool);
    if (!times || !counter) return [];
    const cost = times * buy.cost;
    const room =
      buy.goes === "up" ? counter.max - (counter.sealed ?? 0) - counter.value : counter.value - (counter.min ?? 0);
    return cost <= room ? [{ buy, cost }] : [];
  });
}
interface RulesetCounter {
  value: number;
  max: number;
  min?: number;
  /** What of a pool nothing gives back for now. */
  sealed?: number;
}

/** The buys a tag asks for, by id or label, that this check can have. */
export function rulesetCheckBuys(
  definition: RulesetDefinition,
  check: RulesetCheckKind,
  asked: string | undefined,
  /** The states on the roller's sheet, where a buy may be asked for as well. */
  states: ReadonlyArray<{ id: string; value: string }> = [],
): RulesetCheckBuy[] {
  const wanted = new Set((asked ?? "").split(/[,|]/u).map((word) => word.trim().toLowerCase()));
  return (definition.resolution.buys ?? [])
    .filter(
      (buy) =>
        (wanted.has(buy.id.toLowerCase()) ||
          wanted.has(buy.label.toLowerCase()) ||
          (!!buy.asked && states.some((one) => one.id === buy.asked!.state && one.value === buy.asked!.is))) &&
        rulesetCheckMeets(buy, check),
    )
    .slice(0, 4);
}

/** A failed roll with a bonus added as often as makes it a success (or a success that one bonus lifts into a better band,
 *  as a tie an invoked aspect turns into a success), or null where `most` times does not. Only on rolls read as a sum; a
 *  fumble stays one. What the dice themselves and the Game Master moved the band by still counts. */
export function rulesetRollBoughtUp(
  definition: RulesetDefinition,
  result: SkillCheckResult,
  bonus: number,
  most: number,
): { result: SkillCheckResult; times: number } | null {
  const { resolution } = definition;
  if (result.criticalFailure || result.automatic) return null;
  if (resolution.kind !== "dice-sum" && resolution.kind !== "roll-against") return null;
  const bands = resolution.outcomes?.tiers ?? [];
  if (result.success && (resolution.kind !== "dice-sum" || !result.outcome || result.criticalSuccess)) return null;
  const under = resolution.kind === "roll-against" && resolution.against === "at-most";
  const standing = (label: string | undefined) => bands.findIndex((tier) => tier.label === label);
  // One die's own face, where the bands shift on its highest and its 1.
  const { count, sides } = resolution.dice;
  const chained = resolution.kind === "dice-sum" && (resolution.dice.faces || resolution.openEnded);
  const face = chained ? rulesetKeptFace(resolution, result) : result.usedRoll;
  const natural = resolution.kind !== "dice-sum" || count !== 1 ? 0 : face === sides ? 1 : face === 1 ? -1 : 0;
  const { shift, ...unshifted } = result;
  for (let times = 1; times <= (result.success ? 1 : most); times++) {
    // Under a number, the bonus is room on the number itself, so the record keeps the faces that were thrown.
    const total = result.total + (under ? 0 : bonus * times);
    const dc = result.dc + (under ? bonus * times : 0);
    const margin = under ? dc - total : total - dc;
    const plain = {
      ...unshifted,
      total,
      dc,
      success: margin >= 0,
      criticalSuccess: false,
      criticalFailure: false,
      ...(under ? {} : { modifier: result.modifier + bonus * times }),
    } as SkillCheckResult & { rolls: number[] };
    const read = applyRulesetCheckOutcome(resolution.outcomes, plain as never, {
      margin,
      total,
      fraction: total > 0 ? dc / total : Infinity,
      natural,
      ...(shift ? { shift } : {}),
    }) as SkillCheckResult;
    if (read.success && (!result.success || standing(read.outcome) < standing(result.outcome)))
      return { result: read, times };
  }
  return null;
}
