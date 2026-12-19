// Dying kept as a value (`combat.dying.kind: "value"`) outside a fight: where a sheet stands by the
// rule, and what a change to it makes of their dying. The numbers are the ones a fight goes by.

import type { RulesetDefinition, RulesetSheetBuild } from "../../schemas/ruleset.schema.js";
import { rulesetDyingLimit, rulesetDyingValue, rulesetUndoomedDiesAt } from "../ruleset-combat/dying-value.js";
import {
  applyRulesetSheetOp,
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
    /** The change harmed them, which somebody already down is the worse for. */
    hurt?: boolean;
    /** It may bring back the dead, whom anything else leaves as they are. */
    raises?: boolean;
    /** A rest that sets wounded itself, so dying it ended adds none. */
    setsWounded?: boolean;
  },
): { live: RulesetLiveState; said: string[] } {
  const rule = rulesetDyingValue(definition);
  const was = readRulesetSheetDying(definition, build, before, items);
  const now = readRulesetSheetDying(definition, build, after, items);
  if (!rule || !was || !now || (was.dead && !how.raises)) return { live: after, said: [] };

  let live = after;
  const said: string[] = [];
  const write = (op: RulesetSheetOp, named = "") => {
    const done = applyRulesetSheetOp(definition, build, live, op, undefined, items);
    if (!done.ok) return;
    live = done.live;
    said.push(`${named}${done.now}`);
  };

  const had = was.health?.value ?? 0;
  const down = !!now.health && now.health.max > 0 && now.health.value <= 0;
  const dropped = down && had > 0;
  const struck = dropped || (down && !!how.hurt);
  // Back above 0, or healed there while a sheet still has them dying.
  const wakes = !!now.health && now.health.value > 0 && (had <= 0 || (now.value > 0 && now.health.value > had));

  let value = now.value;
  if (struck && (dropped || value <= 0)) value = rule.down.normal + now.wounded;
  else if (struck) value += rule.damageWhileDown.normal;
  else if (wakes) value = 0;
  const dies = !was.dead && value >= now.limit;
  if (dies) value = now.undoomed;
  const lost = !was.dead && was.value > 0 && value <= 0;

  if (dies && now.health && now.health.value > 0)
    write({ op: "damage", pool: now.health.key, amount: now.health.value + now.health.temp }, `${now.health.label} `);
  if (value !== now.value) write({ op: "track", track: rule.track, to: value });
  if (dies && rule.doomed && now.limit < now.undoomed) {
    const declared = definition.sheet.live.tracks.find((entry) => entry.id === rule.doomed);
    write({ op: "track", track: rule.doomed, to: declared?.default ?? declared?.min ?? 0 });
  }
  if (lost && rule.wounded && !how.setsWounded) write({ op: "track", track: rule.wounded, by: 1 });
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
