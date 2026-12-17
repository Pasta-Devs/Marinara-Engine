import type { RulesetCombatCell } from "@marinara-engine/shared";

/** A shape half laid on the board: the cell it was first set down on, further copies of it, and for
 *  a wall whether it is a ring and which side faces out. */
export interface RulesetAimLay {
  at?: { x: number; y: number };
  also?: Array<{ x: number; y: number }>;
  ring?: boolean;
  side?: "near" | "far";
}

type AimedOption = { area?: { shape?: string; copies?: number } };

/** What an aimed shape sends: where it lands, and how it is laid (1.177, 1.178). */
export interface RulesetAimChoice {
  at: RulesetCombatCell;
  toward?: RulesetCombatCell;
  side?: "near" | "far";
  ring?: boolean;
  also?: RulesetCombatCell[];
}

/** The cells a choice made on the board carries: where a walk goes, or where a shape lands and how
 *  it is laid. */
export type RulesetCellChoice = {
  to?: RulesetCombatCell;
  wall?: RulesetCombatCell;
  /** A lasting area ended instead of a creature (1.427). */
  dispel?: { casterId: string; actionId: string };
  /** A condition struck at to cut it away (1.531). */
  cut?: { holderId: string; condition: string };
  /** Which of its target's conditions it ends (1.427). */
  ends?: string[];
  /** Who goes along on a teleport (1.276). */
  carries?: string[];
  /** Whom a layered wall spares (1.492). */
  designates?: string[];
  /** Stored instead of done (1.524). */
  storesIn?: { holderId: string; item?: number };
  /** How many levels up a target moved to `to` is lifted (1.565). */
  rises?: number;
} & Partial<RulesetAimChoice>;

/** Whether a wall being aimed has been set down and waits for the way it runs: any cell picks it. */
export function rulesetAimTurning(option: AimedOption, lay: RulesetAimLay | undefined): boolean {
  return option.area?.shape === "wall" && !lay?.ring && !!lay?.at;
}

/** Whether a pick that sends this shape is the last of several that laid it (a wall's way, a copy
 *  after the first), which its prompts already name as the confirming one. A ring chosen in the menu
 *  has no square yet: its first pick only shows who it catches, like any single-pick aim. */
export function rulesetAimLaidOverPicks(lay: RulesetAimLay | undefined): boolean {
  return !!lay?.at;
}

/** What is sent for the shape as it is laid so far, or null while nothing has been set down. */
export function rulesetAimSoFar(lay: RulesetAimLay | undefined): RulesetAimChoice | null {
  if (!lay?.at) return null;
  return {
    at: { ...lay.at },
    ...(lay.side ? { side: lay.side } : {}),
    ...(lay.ring ? { ring: true } : {}),
    ...(lay.also?.length ? { also: lay.also.map((cell) => ({ ...cell })) } : {}),
  };
}

/**
 * Picking a cell while a shape is aimed. Most shapes are sent there and then. A wall is set down on
 * the first cell and turned by the second, which is the cell it runs toward (the first again lays
 * it across its maker's line); a ring is sent at once. A shape set down several times (1.178) takes
 * one cell for each copy, and is sent with the last one it may have.
 */
export function rulesetAimTake(
  option: AimedOption,
  lay: RulesetAimLay | undefined,
  cell: RulesetCombatCell,
): { send: RulesetAimChoice } | { lay: RulesetAimLay } {
  const at = { x: cell.x, y: cell.y };
  const area = option.area;
  if (area?.shape === "wall") {
    if (lay?.ring) return { send: { ...rulesetAimSoFar({ ...lay, at })!, ring: true } };
    if (!lay?.at) return { lay: { ...lay, at } };
    const across = lay.at.x === at.x && lay.at.y === at.y;
    return { send: { ...rulesetAimSoFar(lay)!, ...(across ? {} : { toward: at }) } };
  }
  if ((area?.copies ?? 1) > 1) {
    if (!lay?.at) return { lay: { ...lay, at } };
    const taken = [lay.at, ...(lay.also ?? [])].some((one) => one.x === at.x && one.y === at.y);
    if (taken) return { lay };
    const next = { ...lay, also: [...(lay.also ?? []), at] };
    return 1 + next.also.length >= area!.copies! ? { send: rulesetAimSoFar(next)! } : { lay: next };
  }
  return { send: { at } };
}
