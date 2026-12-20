// Dying kept as a value (`combat.dying.kind: "value"`) outside a fight: where a sheet stands by the
// rule, and what a change to it makes of their dying. The numbers are the ones a fight goes by.

import type { RulesetDefinition, RulesetSheetBuild, RulesetValueRef } from "../../schemas/ruleset.schema.js";
import {
  rulesetDyingLimit,
  rulesetDyingValue,
  rulesetRecoveryBase,
  rulesetUndoomedDiesAt,
  spendRulesetRescue,
} from "../ruleset-combat/dying-value.js";
import { rulesetCheckSources } from "./check-effects.js";
import {
  applyRulesetSheetOp,
  emptyRulesetSheetPool,
  evaluateRulesetSheetLive,
  readRulesetLive,
  type RulesetLiveState,
  type RulesetSheetOp,
} from "./live-state.js";
import { resolveRulesetValueRef, type EvaluatedRulesetSheet, type RulesetSheetItem } from "./sheet-math.js";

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
  let evaluated: EvaluatedRulesetSheet | undefined;
  const sheet = () => (evaluated ??= evaluateRulesetSheetLive(definition, build, storedLive, items));
  const numberOf = (ref: number | RulesetValueRef) =>
    typeof ref === "object" ? resolveRulesetValueRef(definition, build, ref, sheet()) : ref;
  // Use the levels still active after conditions and effects have held off any that name them.
  const sources = definition.combat?.levels?.some((level) => level.defeats)
    ? rulesetCheckSources(definition, build, storedLive, items)
    : [];
  const immuneTo = (id: string | undefined) =>
    id !== undefined &&
    sources.some((source) =>
      source.conditionImmunities?.some((one) => one.trim().toLowerCase() === id.trim().toLowerCase()),
    );
  const worked = numberOf(rule.diesAt);
  const undoomed = rulesetUndoomedDiesAt(
    Number.isFinite(worked) ? Math.trunc(worked) : 1,
    track(rule.track)?.max ?? Infinity,
  );
  const value = track(rule.track)?.value ?? 0;
  const limit = rulesetDyingLimit(undoomed, track(rule.doomed)?.value ?? 0);
  const healthRule = definition.combat?.health;
  const health =
    healthRule && "pool" in healthRule
      ? live.pools.find((pool) => !pool.listId && pool.key === healthRule.pool)
      : undefined;
  return {
    value,
    wounded: track(rule.wounded)?.value ?? 0,
    /** The most each count goes to. */
    most: { dying: track(rule.track)?.max ?? Infinity, wounded: track(rule.wounded)?.max ?? Infinity },
    /** The number dying kills at with nothing doomed, and as doomed as they are. */
    undoomed,
    limit,
    dead: value >= limit,
    /** What a recovery check is made against, how far dying has gone included. */
    recoveryDc: rulesetRecoveryBase(numberOf(rule.recovery.dc)) + value,
    /** Past saving whatever their dying: a level that defeats, or no maximum health left. */
    lost:
      (!!health && health.max > 0 && health.sealed >= health.max) ||
      sources.some((level) => level.defeats && !immuneTo(level.track)),
    /** Their health, where the ruleset keeps it in a pool. */
    health,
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
  /** The last rise a rescue undid, from where it began, and how much of it was written one way and not yet
   *  the other: its second writing raises nothing either. `fell` is one that took them down.
   *  `reached` is the number it got to, or was written at, until dying is raised again. */
  undone?: Raised & { from: number; fell: boolean; reached?: number };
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

/** Whether a command by hand writes again a rise that was undone, which its second writing uses up. One put
 *  to a number names where that rise got to, and may name it as often as it likes; a higher number after it,
 *  or any once dying is raised again, is a rise of its own. Written higher or by more than the rule raised it,
 *  it is still that one rise, undone whole as it is when written first. A lowering leaves nothing to write again. */
function writtenAgain(tally: RulesetDyingTally, op: MoveByHand): boolean {
  const { undone } = tally;
  if (!undone) return false;
  if (op.to !== undefined) {
    const { reached } = undone;
    if (reached !== undefined && op.to > undone.from && (undone.hand > 0 || op.to <= reached)) {
      undone.reached = Math.max(reached, op.to);
      undone.hand = Math.min(undone.hand, 0);
      return true;
    }
    delete tally.undone;
    return false;
  }
  if (!op.by) return false;
  if (op.by < 0) {
    delete tally.undone;
    return false;
  }
  if (undone.hand > 0) {
    undone.hand -= op.by;
    return true;
  }
  delete undone.reached;
  return false;
}

/**
 * What a change just made to a sheet outside a fight makes of their dying, where it is kept as a value.
 * Down to no health starts it, harm there raises it, and it ends as health comes back or it is brought to
 * 0, which adds to wounded. At its limit they die, as a fight writes a death: health gone, dying at the
 * undoomed limit and doomed cleared. Where the ruleset names a pool for it, a rise to the limit spends all
 * of that instead and leaves them stable with no dying, no more wounded than they were. Each harm is settled
 * in turn, so one after that starts them dying again. `said` is each thing it did, in the sheet's own words.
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
    /** How far it wrote dying up after its harm, before the track's own most held it. */
    raisesDying?: number;
    /** It may bring back the dead, whom anything else leaves as they are. */
    raises?: boolean;
    /** It was a rest whose own steps set wounded, which has the last word on it. */
    setsWounded?: boolean;
    /** It healed them in a way that adds nothing to wounded. */
    sparesWounded?: boolean;
    /** It was this command, on the dying track or the wounded one. */
    byHand?: MoveByHand & { track: "dying" | "wounded" };
    /** They were dead as the reply began and are not up yet: the dead lose no dying, so gain no wound. */
    wasDead?: boolean;
    /** What the reply has raised before this, kept up to date here. */
    tally?: RulesetDyingTally;
  },
): { live: RulesetLiveState; said: string[]; rescued?: true } {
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
  const emptyHealth = (state: RulesetLiveState) =>
    now.health && emptyRulesetSheetPool(definition, build, state, now.health.key, items);
  const fall: RulesetSheetOp | undefined =
    rule.condition && !now.out ? { op: "condition", condition: rule.condition, active: true } : undefined;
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
  // Dying is written once at the end, but a derived limit can depend on the value reached by each blow.
  const atDying = (state: unknown, to: number) => {
    const moved = applyRulesetSheetOp(
      definition,
      build,
      state,
      { op: "track", track: rule.track, to },
      undefined,
      items,
    );
    return readRulesetSheetDying(definition, build, moved.ok ? moved.live : state, items)!;
  };
  // Only rescue opts into checking the limit at each rise. Older rules compare the whole command
  // with the limit the sheet had before its blows raised dying (1.875).
  const previewLimit = !!rule.rescue && typeof rule.diesAt === "object" && rule.diesAt.const === undefined;
  let pending = after;
  const limitAt = (value: number) => (previewLimit ? atDying(pending, value).limit : now.limit);
  // Harm precedes any doomed added by this command. Compare both sheets at the same dying value.
  const kills = (value: number) =>
    value >= limitAt(value) && value >= (previewLimit ? atDying(before, value).limit : was.limit);
  let rescued = false;
  const rescue = (from: number, reached: number, remaining = 0): boolean => {
    if (!rule.rescue || was.dead || reached <= from || !kills(reached)) return false;
    const raised = how.raisesDying ?? 0;
    if (blows > 0 && raised > 0 && raised >= limitAt(raised)) return false;
    // Check where this blow would leave them. The limit can read either pool and the fall can
    // hold off a defeating level. Later blows in this command use the new limit.
    const paid = spendRulesetRescue(definition, build, live, items);
    if (!paid) return false;
    const emptied = now.health && now.health.value > 0 ? emptyHealth(paid.live) : undefined;
    const candidate = emptied?.live ?? paid.live;
    const lifted = applyRulesetSheetOp(
      definition,
      build,
      candidate,
      { op: "track", track: rule.track, to: remaining },
      undefined,
      items,
    );
    if (!lifted.ok) return false;
    const fallen = fall ? applyRulesetSheetOp(definition, build, lifted.live, fall, undefined, items) : lifted;
    if (!fallen.ok) return false;
    const left = readRulesetSheetDying(definition, build, fallen.live, items);
    if (!left || left.dead || left.lost) return false;
    pending = fallen.live;
    // The final track and condition writes follow the last blow.
    live = candidate;
    said.push(`${paid.now} (${paid.amount} spent)`);
    if (emptied) said.push(`${now.health!.label} ${emptied.now}`);
    const { hand, rule: ruled } = tally.dying;
    const began = reached - counted(tally.dying);
    tally.undone = { from: began, fell: began <= 0 && ruled === 0, hand: ruled - hand, rule: hand - ruled, reached };
    tally.dying = rulesetDyingTally().dying;
    rescued = true;
    return true;
  };
  if (wakes) delete tally.undone;
  const again = byHand?.track === "dying" && writtenAgain(tally, byHand);
  let value = again ? was.value : moved("dying", was.value, now.value);
  if (!struck && !wakes && rescue(was.value, value)) value = 0;
  let from = struck ? was.value : value;
  for (let blow = 0; blow < blows; blow += 1) {
    const { undone } = tally;
    if (undone && undone.rule > 0) {
      undone.rule -= undone.fell ? rule.down.normal + now.wounded : rule.damageWhileDown.normal;
      undone.fell = false;
      continue;
    }
    delete undone?.reached;
    const before = value - counted(tally.dying);
    // Starting to die, unless the rule has them dying already.
    const starts = (dropped && blow === 0) || (before <= 0 && tally.dying.rule === 0);
    const by = starts ? Math.max(0, rule.down.normal + now.wounded - before) : rule.damageWhileDown.normal;
    value += raisedByRule(tally.dying, by, now.most.dying - value);
    // Brought back from its harm, they have what it raised dying by after that on top of nothing.
    const harmed = starts ? Math.max(was.value, rule.down.normal + now.wounded) : was.value + by;
    const remaining = how.raisesDying && kills(harmed) ? Math.max(0, how.raisesDying) : 0;
    if (rescue(from, value, remaining)) value = remaining;
    else if (rule.rescue && blow + 1 < blows && value >= limitAt(value)) break;
    from = value;
  }
  if (!struck && wakes) value = 0;
  const dies = !was.dead && value >= limitAt(value);
  if (dies) {
    const emptied = emptyHealth(live);
    if (emptied) {
      live = emptied.live;
      said.push(`${now.health!.label} ${emptied.now}`);
    }
    if (rule.doomed && now.limit < now.undoomed) write({ op: "track", track: rule.doomed, to: 0 });
    // The limit may read both doomed and the dying value that killed them.
    const reached = previewLimit ? atDying(live, value) : readRulesetSheetDying(definition, build, live, items)!;
    // Moving to the undoomed limit can change that limit again. Keep the lethal value in that
    // case, or use the track maximum if clearing doomed made both values survivable.
    if (!previewLimit || reached.undoomed === value || atDying(live, reached.undoomed).dead) value = reached.undoomed;
    else if (!reached.dead) value = now.most.dying;
  }
  const lost = !rescued && !was.dead && !how.wasDead && was.value > 0 && value <= 0;
  if (value <= 0) tally.dying = rulesetDyingTally().dying;
  const wounded = moved("wounded", was.wounded, now.wounded);

  if (value !== now.value) write({ op: "track", track: rule.track, to: value });
  if (rule.wounded && wounded !== now.wounded) write({ op: "track", track: rule.wounded, to: wounded });
  if (lost && rule.wounded && !how.setsWounded && !how.sparesWounded)
    write({ op: "track", track: rule.wounded, by: raisedByRule(tally.wounded, 1, now.most.wounded - wounded) });
  const felled = struck || dies || rescued;
  if (felled && fall) write(fall);
  else if (!felled && wakes && now.out && rule.condition)
    write({ op: "condition", condition: rule.condition, active: false });

  const standing = !rescued && !!now.health && now.health.value > 0;
  if ((lost || (rescued && value <= 0)) && !standing) {
    live = { ...live, stable: true };
    said.push("stable");
  } else if (live.stable && (value > 0 || standing)) {
    live = { ...live };
    delete live.stable;
  }
  if (dies) said.push("dead");
  return { live, said, ...(rescued ? { rescued: true } : {}) };
}
