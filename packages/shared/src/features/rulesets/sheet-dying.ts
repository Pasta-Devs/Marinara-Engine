// Dying kept as a value (`combat.dying.kind: "value"`) outside a fight: where a sheet stands by the
// rule, and what a change to it makes of their dying. The numbers are the ones a fight goes by.

import type { RulesetDefinition, RulesetSheetBuild } from "../../schemas/ruleset.schema.js";
import { rulesetDyingLimit, rulesetDyingValue, rulesetUndoomedDiesAt } from "../ruleset-combat/dying-value.js";
import {
  applyRulesetSheetOp,
  emptyRulesetSheetPool,
  evaluateRulesetSheetLive,
  readRulesetLive,
  type RulesetLiveState,
  type RulesetSheetOp,
} from "./live-state.js";
import { resolveRulesetValueRef, type RulesetSheetItem } from "./sheet-math.js";

/** Where a sheet stands by a dying kept as a value, or undefined for a ruleset without one. */
export function readRulesetSheetDying(
  definition: RulesetDefinition,
  build: RulesetSheetBuild,
  storedLive: unknown,
  items?: ReadonlyArray<RulesetSheetItem>,
) {
  const rule = rulesetDyingValue(definition);
  if (!rule) return undefined;
  const live = readRulesetLive(definition, build, storedLive, items);
  const track = (id: string | undefined) => live.tracks.find((entry) => entry.id === id);
  const worked =
    typeof rule.diesAt === "object"
      ? resolveRulesetValueRef(
          definition,
          build,
          rule.diesAt,
          evaluateRulesetSheetLive(definition, build, storedLive, items),
        )
      : rule.diesAt;
  const undoomed = rulesetUndoomedDiesAt(
    Number.isFinite(worked) ? Math.trunc(worked) : 1,
    track(rule.track)?.max ?? Infinity,
  );
  const value = track(rule.track)?.value ?? 0;
  const limit = rulesetDyingLimit(undoomed, track(rule.doomed)?.value ?? 0);
  const health = definition.combat?.health;
  return {
    value,
    wounded: track(rule.wounded)?.value ?? 0,
    /** The most each count goes to. */
    most: { dying: track(rule.track)?.max ?? Infinity, wounded: track(rule.wounded)?.max ?? Infinity },
    /** The number dying kills at with nothing doomed, and as doomed as they are. */
    undoomed,
    limit,
    dead: value >= limit,
    /** Their health, where the ruleset keeps it in a pool. */
    health:
      health && "pool" in health ? live.pools.find((pool) => !pool.listId && pool.key === health.pool) : undefined,
    out: live.conditions.some((entry) => entry.id === rule.condition && entry.active),
  };
}

/** How far one count has been raised in a reply, by hand and by the rule. One event may be written both
 *  ways, in either order, so the larger of the two is what counts, never their sum. */
interface Raised {
  hand: number;
  rule: number;
}

/** What a reply has raised so far on one character's sheet. */
export interface RulesetDyingTally {
  dying: Raised;
  wounded: Raised;
}

export const rulesetDyingTally = (): RulesetDyingTally => ({
  dying: { hand: 0, rule: 0 },
  wounded: { hand: 0, rule: 0 },
});

const counted = (raised: Raised) => Math.max(raised.hand, raised.rule);

/** How much further the rule raises a count, past what was already raised by hand and with `room` left
 *  above where it stands. */
function raisedByRule(raised: Raised, by: number, room: number): number {
  const had = counted(raised);
  raised.rule = Math.min(raised.rule + by, had + Math.max(0, room));
  return counted(raised) - had;
}

/** A track command as written: put to a number, or moved by one, no further than `upTo`. */
interface MoveByHand {
  to?: number;
  by?: number;
  upTo?: number;
}

/** A count lowered takes back what the reply had raised it by, as far as it goes, so a raise taken back
 *  stands for nothing that comes after it. */
function takenBack(raised: Raised, by: number): void {
  const left = Math.max(0, counted(raised) - Math.max(0, by));
  raised.hand = Math.min(raised.hand, left);
  raised.rule = Math.min(raised.rule, left);
}

/** Where a count stands after a command moved it by hand from `from`: put to a number, it is raised from
 *  where it stood before the reply raised it, and never past `most`. Anything but a raise lands where the
 *  command put it. */
function movedByHand(raised: Raised, op: MoveByHand, from: number, landed: number, most: number): number {
  const had = counted(raised);
  const unraised = from - had;
  if (op.to !== undefined ? op.to <= unraised : !op.by || op.by < 0) {
    takenBack(raised, from - landed);
    return landed;
  }
  raised.hand =
    op.to !== undefined
      ? Math.min(op.to, most) - unraised
      : Math.max(raised.hand, Math.min(raised.hand + op.by!, Math.min(op.upTo ?? most, most) - unraised));
  return from + counted(raised) - had;
}

/**
 * What a change just made to a sheet outside a fight makes of their dying, where it is kept as a value.
 * Down to no health starts it, harm there raises it, and it ends as health comes back or it is brought to
 * 0, which adds to wounded. At its limit they die, as a fight writes a death: health gone, dying at the
 * undoomed limit and doomed cleared. `said` is each thing it did, in the sheet's own words.
 */
export function settleRulesetSheetDying(
  definition: RulesetDefinition,
  build: RulesetSheetBuild,
  before: unknown,
  after: RulesetLiveState,
  items: ReadonlyArray<RulesetSheetItem> | undefined,
  how: {
    /** How many times the change harmed them, which somebody already down is the worse for each time. The
     *  one that took them down is among them. */
    blows?: number;
    /** It may bring back the dead, whom anything else leaves as they are. */
    raises?: boolean;
    /** It was a rest whose own steps set wounded, which has the last word on it. */
    setsWounded?: boolean;
    /** It was this command, on the dying track or the wounded one. */
    byHand?: MoveByHand & { track: "dying" | "wounded" };
    /** They were dead as the reply began and are not up yet: the dead lose no dying, so gain no wound. */
    wasDead?: boolean;
    /** What the reply has raised before this, kept up to date here. */
    tally?: RulesetDyingTally;
  },
): { live: RulesetLiveState; said: string[] } {
  const rule = rulesetDyingValue(definition);
  const was = readRulesetSheetDying(definition, build, before, items);
  const now = readRulesetSheetDying(definition, build, after, items);
  if (!rule || !was || !now || (was.dead && !how.raises)) return { live: after, said: [] };

  let live = after;
  const said: string[] = [];
  const write = (op: RulesetSheetOp) => {
    const done = applyRulesetSheetOp(definition, build, live, op, undefined, items);
    if (!done.ok) return;
    live = done.live;
    said.push(done.now);
  };

  const had = was.health?.value ?? 0;
  const down = !!now.health && now.health.max > 0 && now.health.value <= 0;
  const dropped = down && had > 0;
  const blows = down ? Math.max(dropped ? 1 : 0, how.blows ?? 0) : 0;
  const struck = blows > 0;
  // Back above 0, or healed there while a sheet still has them dying.
  const wakes = !!now.health && now.health.value > 0 && (had <= 0 || (now.value > 0 && now.health.value > had));

  const tally = how.tally ?? rulesetDyingTally();
  const { byHand } = how;
  // A change that lowered a count by itself, as a rest may, takes back raises as a lowering by hand does.
  const moved = (track: "dying" | "wounded", from: number, landed: number) => {
    if (byHand?.track === track) return movedByHand(tally[track], byHand, from, landed, now.most[track]);
    takenBack(tally[track], from - landed);
    return landed;
  };
  let value = moved("dying", was.value, now.value);
  for (let blow = 0; blow < blows; blow += 1) {
    const before = value - counted(tally.dying);
    // Starting to die, unless the rule has them dying already.
    const starts = (dropped && blow === 0) || (before <= 0 && tally.dying.rule === 0);
    const by = starts ? Math.max(0, rule.down.normal + now.wounded - before) : rule.damageWhileDown.normal;
    value += raisedByRule(tally.dying, by, now.most.dying - value);
  }
  if (!struck && wakes) value = 0;
  const dies = !was.dead && value >= now.limit;
  if (dies) {
    const emptied = now.health && emptyRulesetSheetPool(definition, build, live, now.health.key, items);
    if (emptied) {
      live = emptied.live;
      said.push(`${now.health!.label} ${emptied.now}`);
    }
    if (rule.doomed && now.limit < now.undoomed) write({ op: "track", track: rule.doomed, to: 0 });
    // Read as the sheet now stands: the limit may itself read doomed.
    value = readRulesetSheetDying(definition, build, live, items)!.undoomed;
  }
  const lost = !was.dead && !how.wasDead && was.value > 0 && value <= 0;
  if (value <= 0) tally.dying = rulesetDyingTally().dying;
  const wounded = moved("wounded", was.wounded, now.wounded);

  if (value !== now.value) write({ op: "track", track: rule.track, to: value });
  if (rule.wounded && wounded !== now.wounded) write({ op: "track", track: rule.wounded, to: wounded });
  if (lost && rule.wounded && !how.setsWounded)
    write({ op: "track", track: rule.wounded, by: raisedByRule(tally.wounded, 1, now.most.wounded - wounded) });
  if (rule.condition && (struck || dies ? !now.out : wakes && now.out))
    write({ op: "condition", condition: rule.condition, active: struck || dies });

  const standing = !!now.health && now.health.value > 0;
  if (lost && !standing) {
    live = { ...live, stable: true };
    said.push("stable");
  } else if (live.stable && (value > 0 || standing)) {
    live = { ...live };
    delete live.stable;
  }
  if (dies) said.push("dead");
  return { live, said };
}
