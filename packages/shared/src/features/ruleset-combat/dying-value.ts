// Dying kept as one number (`combat.dying.kind: "value"`): how far it may go, and what a recovery
// check does to it.
//
// The arithmetic takes numbers and nothing else, so a sheet read outside a fight follows the same
// rule. What is asked of a combatant is read off the combatant's own sheet.

import type { RulesetCombatDyingValue, RulesetDefinition, RulesetSheetBuild } from "../../schemas/ruleset.schema.js";
import {
  applyRulesetSheetOp,
  emptyRulesetSheetPool,
  readRulesetLive,
  RULESET_OP_AMOUNT_MAX,
  type RulesetLiveState,
} from "../rulesets/live-state.js";
import type { RulesetSheetItem } from "../rulesets/sheet-math.js";
import { writeRulesetSheet } from "./encounter.js";
import { rulesetSheetValue } from "./options.js";
import type { RulesetCombatant } from "./types.js";

/** Where a recovery check lands. */
export type RulesetRecoveryBand = "critical-success" | "success" | "failure" | "critical-failure";

const BANDS: readonly RulesetRecoveryBand[] = ["critical-failure", "failure", "success", "critical-success"];

/** What each band does to dying. */
export const RULESET_RECOVERY_CHANGE: Readonly<Record<RulesetRecoveryBand, number>> = {
  "critical-success": -2,
  success: -1,
  failure: 1,
  "critical-failure": 2,
};

/** The number dying kills at: where it kills undoomed, less how doomed they are, never below 0. */
export function rulesetDyingLimit(diesAt: number, doomed: number): number {
  return Math.max(0, diesAt - doomed);
}

/** The number dying kills at with nothing doomed: what the rule says, but never more than the dying track
 *  can read, as a sheet could not tell somebody dead past its most from somebody dying at it. At least 1. */
export function rulesetUndoomedDiesAt(diesAt: number, trackMax: number): number {
  return Math.max(1, Math.min(diesAt, trackMax));
}

/** The band a flat check lands in: 10 or more either side of the difficulty is a critical one, and
 *  then the die's highest face moves it a band up and its lowest a band down. */
export function recoveryBand(kept: number, difficulty: number, sides: number): RulesetRecoveryBand {
  const margin = kept - difficulty;
  const band = margin >= 10 ? 3 : margin >= 0 ? 2 : margin > -10 ? 1 : 0;
  const moved = band + (kept === sides ? 1 : kept === 1 ? -1 : 0);
  return BANDS[Math.min(3, Math.max(0, moved))]!;
}

/** The ruleset's dying, where it is kept as a value. */
export function rulesetDyingValue(definition: RulesetDefinition): RulesetCombatDyingValue | undefined {
  const dying = definition.combat?.dying;
  return dying?.kind === "value" ? dying : undefined;
}

function sheetTrack(definition: RulesetDefinition, combatant: RulesetCombatant, track: string | undefined) {
  if (!combatant.sheet || track === undefined) return undefined;
  const { build, live, items } = combatant.sheet;
  return readRulesetLive(definition, build, live, items).tracks.find((entry) => entry.id === track);
}

/** Where a live track of a combatant's own sheet stands, 0 with no sheet or no such track. */
export function rulesetTrackValue(
  definition: RulesetDefinition,
  combatant: RulesetCombatant,
  track: string | undefined,
): number {
  return sheetTrack(definition, combatant, track)?.value ?? 0;
}

/** The number dying kills this combatant at with nothing doomed about them: `diesAt` alone, as far as
 *  their own dying track goes. */
export function rulesetUndoomedLimit(definition: RulesetDefinition, combatant: RulesetCombatant): number {
  const dying = rulesetDyingValue(definition);
  const diesAt =
    typeof dying?.diesAt === "object" ? rulesetSheetValue(definition, combatant, dying.diesAt) : dying?.diesAt;
  return rulesetUndoomedDiesAt(diesAt ?? 1, sheetTrack(definition, combatant, dying?.track)?.max ?? Infinity);
}

/** Rules with rescue (1.876) preview the limit at the proposed dying value before spending.
 *  Without rescue the limit is still read from the current sheet, as in 1.875. */
export function rulesetDiesAt(definition: RulesetDefinition, combatant: RulesetCombatant, reached?: number): number {
  const dying = rulesetDyingValue(definition);
  if (
    reached !== undefined &&
    combatant.sheet &&
    dying?.rescue &&
    typeof dying.diesAt === "object" &&
    (dying.diesAt.derived !== undefined || dying.diesAt.liveTrack === dying.track)
  ) {
    const candidate = { ...combatant, sheet: { ...combatant.sheet } };
    if (writeRulesetSheet(definition, candidate, { op: "track", track: dying.track, to: reached }))
      combatant = candidate;
  }
  return rulesetDyingLimit(
    rulesetUndoomedLimit(definition, combatant),
    rulesetTrackValue(definition, combatant, dying?.doomed),
  );
}

/** The number a recovery check is made against before dying is added: what the sheet works out, whole and
 *  from 1 to 100, and 1 where it works out no number. */
export function rulesetRecoveryBase(worked: number): number {
  return Number.isFinite(worked) ? Math.min(100, Math.max(1, Math.trunc(worked))) : 1;
}

/** What this combatant's recovery check is made against now: the rule's number, off their own sheet where
 *  it is kept there, and how far dying has gone. Nothing without the rule. */
export function rulesetRecoveryDc(definition: RulesetDefinition, combatant: RulesetCombatant): number | undefined {
  const dying = rulesetDyingValue(definition);
  if (!dying) return undefined;
  const { dc } = dying.recovery;
  const worked = typeof dc === "object" ? rulesetSheetValue(definition, combatant, dc) : dc;
  return rulesetRecoveryBase(worked ?? NaN) + rulesetTrackValue(definition, combatant, dying.track);
}

/** What dropping to 0 puts dying at: more from a critical, and wounded on top. */
export function rulesetDyingFrom(
  definition: RulesetDefinition,
  combatant: RulesetCombatant,
  dying: RulesetCombatDyingValue,
  critical: boolean,
): number {
  return (critical ? dying.down.critical : dying.down.normal) + rulesetTrackValue(definition, combatant, dying.wounded);
}

/** All of the pool a rescue spends taken off a sheet, where the ruleset names one and at least 1 of it is
 *  left: the sheet after it, what it cost, and the pool in the sheet's own words. */
export function spendRulesetRescue(
  definition: RulesetDefinition,
  build: RulesetSheetBuild,
  stored: unknown,
  items?: ReadonlyArray<RulesetSheetItem>,
): { live: RulesetLiveState; pool: string; amount: number; now: string } | undefined {
  const id = rulesetDyingValue(definition)?.rescue?.pool;
  if (id === undefined) return undefined;
  const pool = readRulesetLive(definition, build, stored, items).pools.find((one) => !one.listId && one.key === id);
  if (!pool || pool.value < 1) return undefined;
  let paid: { live: RulesetLiveState; now: string } | undefined;
  // One command takes only so much.
  let left = pool.value;
  while (left > 0) {
    const amount = Math.min(left, RULESET_OP_AMOUNT_MAX);
    const done = applyRulesetSheetOp(
      definition,
      build,
      paid?.live ?? stored,
      { op: "spend", pool: id, amount },
      undefined,
      items,
    );
    if (!done.ok) return undefined;
    paid = done;
    left -= amount;
  }
  return paid && { live: paid.live, pool: id, amount: pool.value, now: `${pool.label} ${paid.now}` };
}

/** Brought back from what would kill them as dying goes up, where the ruleset names a pool for it: all of it
 *  is spent, and they lie stable with no dying, no more wounded than they were. Nothing with none of it
 *  left, or where doomed alone has brought the number that kills to 0. What it cost, where it was paid. */
export function rescueRulesetDying(
  definition: RulesetDefinition,
  combatant: RulesetCombatant,
  from: number,
  reached: number,
  defeated: (candidate: RulesetCombatant) => boolean,
  diesAt: number,
): { pool: string; amount: number } | undefined {
  const dying = rulesetDyingValue(definition);
  if (!dying?.rescue || !combatant.sheet) return undefined;
  if (reached <= from || reached < diesAt) return undefined;
  // Doomed alone may already have killed them, or the rise itself may have lowered the limit to zero.
  if (diesAt <= 0 && rulesetDiesAt(definition, combatant, from) <= 0) return undefined;
  const { build, live, items } = combatant.sheet;
  const paid = spendRulesetRescue(definition, build, live, items);
  if (!paid) return undefined;
  const candidate = { ...combatant, sheet: { ...combatant.sheet, live: paid.live } };
  if (!writeRulesetSheet(definition, candidate, { op: "track", track: dying.track, to: 0 })) return undefined;
  if (rulesetDiesAt(definition, candidate) <= 0 || defeated(candidate)) return undefined;
  combatant.sheet.live = candidate.sheet.live;
  combatant.stable = true;
  return { pool: paid.pool, amount: paid.amount };
}

/** A death told on the sheet, where dying is a value: no health is left, doomed clears, which puts the
 *  limit back up, and dying goes to the limit as it then stands, so the sheet still reads dead. */
export function writeRulesetDeath(definition: RulesetDefinition, combatant: RulesetCombatant): void {
  const dying = rulesetDyingValue(definition);
  if (!dying) return;
  const health = definition.combat?.health;
  if (combatant.sheet && health && "pool" in health) {
    const { build, live, items } = combatant.sheet;
    combatant.sheet.live = emptyRulesetSheetPool(definition, build, live, health.pool, items)?.live ?? live;
  }
  if (dying.doomed) writeRulesetSheet(definition, combatant, { op: "track", track: dying.doomed, to: 0 });
  let to = rulesetUndoomedLimit(definition, combatant);
  // A step table may raise the limit when dying moves to it. Preserve a lethal value on the sheet.
  if (dying.rescue && typeof dying.diesAt === "object" && to < rulesetDiesAt(definition, combatant, to)) {
    const track = sheetTrack(definition, combatant, dying.track);
    if (track) to = track.value >= to ? track.value : track.max;
  }
  writeRulesetSheet(definition, combatant, { op: "track", track: dying.track, to });
}
