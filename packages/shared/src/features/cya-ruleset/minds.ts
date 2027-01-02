// How a foe of a Choose Your Action fight decides: which of its moves, and at whom. Its kind says how likely each move
// is (`weight`); what has happened so far and its temperament do the rest. (Drawn by weight alone, with the target by
// lot, foes mostly just got in each other's way.)
import type { CyaAction, CyaContext, CyaUnit } from "../cya-combat/types.js";
import type { RulesetCyaEffect, RulesetCyaFoe } from "../../schemas/ruleset-cya.schema.js";
import type { CombatTemperament } from "../combat-ai.js";
import { fighterData } from "./fighters.js";

export type CyaTemper = CombatTemperament | "mindless";

/** What it is like by its kind's mind, where the story does not say. */
const BY_MIND: Record<RulesetCyaFoe["mind"], CyaTemper> = {
  mindless: "mindless",
  beast: "hungry",
  person: "opportunistic",
  leader: "methodical",
  alien: "cruel",
};

export const cyaTemper = (unit: CyaUnit): CyaTemper => {
  const { temper, foe } = fighterData(unit);
  return foe?.mind === "mindless" ? "mindless" : (temper ?? BY_MIND[foe?.mind ?? "person"]);
};

const is = (temper: CyaTemper, ...of: CyaTemper[]) => of.includes(temper);

/** One thing it could do now. */
export interface CyaLikely {
  action: CyaAction;
  target?: CyaUnit;
  /** How much it wants to, beside the others. */
  score: number;
  /** What speaks most for it. */
  why: "habit" | "hurt" | "threat" | "revenge" | "opening" | "finish" | "hinder" | "itself" | "helps" | "worth";
}

/** What a move does, as far as a decision asks. */
export interface CyaMoveFacts {
  action: CyaAction;
  weight: number;
  /** The harm it does on average, beside the worst of its moves: 0 to 1. */
  harm: number;
  /** The conditions it puts on whom it hits, and whether it costs them a turn or weakens their next roll. */
  conditions: readonly string[];
  stops: boolean;
  /** What it is expected to achieve against each target (or under "" with none), in shares of somebody's health. */
  worth?: Readonly<Record<string, number>>;
}

/** How much a foe goes by what is likely to work: a leader most, a beast little, a mindless thing not at all. */
export const cyaReckons = (unit: CyaUnit): number =>
  cyaTemper(unit) === "mindless"
    ? 0
    : { mindless: 0, beast: 0.5, person: 1, alien: 1, leader: 1.3 }[fighterData(unit).foe?.mind ?? "person"];

/** What a move's effects do to the one they are aimed at. */
export function cyaMoveHinders(effects: readonly RulesetCyaEffect[]): Pick<CyaMoveFacts, "conditions" | "stops"> {
  const theirs = effects.filter((one) => one.to === "target" || one.to === "target-side");
  return {
    conditions: theirs.flatMap((one) => (one.condition && !one.condition.off ? [one.condition.id] : [])),
    stops: theirs.some((one) => !!one.loses || (one.next?.dice ?? 0) < 0 || (one.next?.bonus ?? 0) < 0),
  };
}

/** Everything a foe could do now with how much it wants to, the likeliest first. */
export function cyaLikely(
  ctx: Pick<CyaContext, "unit">,
  unit: CyaUnit,
  moves: readonly CyaMoveFacts[],
  /** How much is left of somebody, 0 to 1. */
  part: (unit: CyaUnit) => number,
): CyaLikely[] {
  const temper = cyaTemper(unit);
  const data = fighterData(unit);
  const thinks = temper !== "mindless" && data.foe?.mind !== "beast";
  const own = part(unit);
  const struck = Object.values(data.struck ?? {}).reduce((sum, one) => sum + one, 0);
  const out: CyaLikely[] = [];
  const good = moves.flatMap((move) => Object.values(move.worth ?? {}).filter((one) => one > 0));
  const usual = good.reduce((sum, one) => sum + one, 0) / Math.max(1, good.length);
  // Worth beside what its moves usually achieve. A poor prospect stays possible: nobody reads the dice beforehand.
  const pays = (move: CyaMoveFacts, target = "") => {
    const worth = move.worth?.[target];
    if (worth === undefined || !usual) return 1;
    return Math.pow(Math.max(0.2, Math.min(3, 0.3 + (0.7 * worth) / usual)), cyaReckons(unit));
  };
  for (const move of moves) {
    let base = move.weight;
    // The same thing over and over is met with the same answer.
    const again = data.last?.action === move.action.id ? data.last.times : 0;
    if (again && moves.length > 1)
      base *= temper === "mindless" ? [0.8, 0.5, 0.3][Math.min(3, again) - 1]! : Math.pow(0.45, Math.min(3, again));
    // Nor two things by turns, where it knows more than two.
    else if (moves.length > 2)
      base *= Math.pow(0.75, (data.recent ?? []).filter((one) => one === move.action.id).length);
    // What did not work is tried less, what did is tried again.
    if (thinks) base *= 1 + 0.25 * Math.max(-2, Math.min(2, data.tried?.[move.action.id] ?? 0));
    const hinders = move.stops || move.conditions.length > 0;
    if (own < 0.35) {
      if (is(temper, "reckless", "fanatical", "territorial")) base *= 0.6 + move.harm;
      if (is(temper, "cautious", "cowardly", "patient") && hinders) base *= 1.6;
    }
    const aimed = move.action.targets?.ids ?? [];
    if (!aimed.length) {
      out.push({ action: move.action, score: base * pays(move), why: "itself" });
      continue;
    }
    for (const id of aimed) {
      const target = ctx.unit(id);
      if (!target) continue;
      if (target.side === unit.side) {
        const cares = is(temper, "supportive", "protective", "coordinated", "disciplined")
          ? 1.6
          : is(temper, "cruel", "cowardly", "hungry", "reckless", "arrogant")
            ? 0.5
            : 1;
        out.push({
          action: move.action,
          target,
          score: (base * cares * pays(move, id)) / Math.sqrt(aimed.length),
          why: "helps",
        });
        continue;
      }
      const theirs = fighterData(target);
      const left = part(target);
      const reasons: Array<[CyaLikely["why"], number]> = [["worth", pays(move, id)]];
      // Somebody already held or shaken is not held again: they are struck.
      const held = move.conditions.filter((one) => theirs.on?.[one] !== undefined);
      const bound = (theirs.lost ?? 0) > 0 || Object.keys(theirs.on ?? {}).length > 0;
      if (hinders && move.harm < 0.5)
        reasons.push(["hinder", held.length || (move.stops && (theirs.lost ?? 0) > 0) ? 0.15 : 1.1]);
      else if (held.length && held.length === move.conditions.length) reasons.push(["hinder", 0.6]);
      if (bound && move.harm >= 0.5 && thinks)
        reasons.push(["opening", is(temper, "coordinated", "disciplined", "methodical", "opportunistic") ? 1.7 : 1.3]);
      // The wounded draw some, and shame others.
      if (is(temper, "cruel", "opportunistic", "hungry", "cowardly")) reasons.push(["hurt", 1 + 1.2 * (1 - left)]);
      else if (is(temper, "honourable") && left < 0.3) reasons.push(["hurt", 0.35]);
      if (thinks && left < 0.3 && move.harm >= 0.5 && !is(temper, "honourable")) reasons.push(["finish", 1.4]);
      // Whoever does it the most harm has to be dealt with, and whoever struck last is remembered.
      const share = struck ? (data.struck?.[target.id] ?? 0) / struck : 0;
      if (thinks && share)
        reasons.push([
          "threat",
          1 + share * (is(temper, "protective", "disciplined", "methodical", "arrogant") ? 1.2 : 0.6),
        ]);
      if (data.by === target.id)
        reasons.push(["revenge", is(temper, "reckless", "territorial", "fanatical", "arrogant") ? 2 : 1.2]);
      if (target.helper) reasons.push(["habit", 0.7]);
      const [why, most] = [...reasons].sort((a, b) => b[1] - a[1])[0] ?? ["habit", 1];
      out.push({
        action: move.action,
        target,
        score: reasons.reduce((all, [, by]) => all * by, base) / Math.sqrt(aimed.length),
        why: most > 1 ? why : "habit",
      });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

/** How surely it does the best of them: a leader rarely blunders, a beast follows its nose. */
export const cyaResolve = (unit: CyaUnit): number =>
  ({ mindless: 1, beast: 1.2, person: 1.6, alien: 1.8, leader: 2.4 })[fighterData(unit).foe?.mind ?? "person"];

/** What it did, for the next time it decides. */
export function cyaDid(unit: CyaUnit, action: string): void {
  const data = fighterData(unit);
  data.last = { action, times: data.last?.action === action ? data.last.times + 1 : 1 };
  data.recent = [...(data.recent ?? []), action].slice(-4);
}
