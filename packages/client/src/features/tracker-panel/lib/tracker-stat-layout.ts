import {
  activePersonaStatRange,
  personaStatMin,
  statFillPercent,
  type CharacterStat,
  type PersonaStatBar,
} from "@marinara-engine/shared";
import { PERSONA_ADD_STAT_DENSITY_HEIGHT_REM, PERSONA_STAT_DENSITY_HEIGHT_REM } from "./tracker-panel.constants";
import type { TrackerStatDensity } from "../tracker-panel.types";
import type { TrackerStatDisplayMode } from "../../../stores/ui.store";

export function shouldRenderStatGauges(
  displayMode: TrackerStatDisplayMode,
  addMode: boolean,
  deleteMode: boolean,
  lockMode: boolean,
) {
  return displayMode === "gauges" && !addMode && !deleteMode && !lockMode;
}

export function trackerStatStackHeight(statCount: number, density: TrackerStatDensity, includeAdd: boolean) {
  return (
    statCount * PERSONA_STAT_DENSITY_HEIGHT_REM[density] +
    (includeAdd ? PERSONA_ADD_STAT_DENSITY_HEIGHT_REM[density] : 0)
  );
}

export function getTrackerStatDensity(statCount: number, includeAdd: boolean, allowance: number): TrackerStatDensity {
  if (trackerStatStackHeight(statCount, "normal", includeAdd) <= allowance) return "normal";
  if (trackerStatStackHeight(statCount, "compact", includeAdd) <= allowance) return "compact";
  return "tight";
}

export function coerceStatNumber(value: unknown, fallback = 0) {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

/** `bar` is the persona card's bar behind the row; every other stat has none and starts at 0. */
export function getStatMin(stat: CharacterStat, bar?: PersonaStatBar) {
  return personaStatMin(bar, coerceStatNumber(stat.max));
}

export function getStatPercent(stat: CharacterStat, bar?: PersonaStatBar) {
  return statFillPercent(coerceStatNumber(stat.value), coerceStatNumber(stat.max), getStatMin(stat, bar));
}

/** What the card says about the value a row has now. */
export function getStatRange(stat: CharacterStat, bar?: PersonaStatBar) {
  return activePersonaStatRange(bar, coerceStatNumber(stat.value), coerceStatNumber(stat.max));
}

/** The lowest maximum that can be typed: one step above the minimum the bar's card sets, never below 0. */
export function getLowestStatMax(bar?: PersonaStatBar) {
  return bar?.min === undefined ? 0 : Math.max(0, Math.floor(bar.min) + 1);
}

/** The bounds a typed value keeps to: only a bar whose card sets a minimum has them. */
export function getStatEditBounds(stat: CharacterStat, bar?: PersonaStatBar): { min?: number; max?: number } {
  const max = coerceStatNumber(stat.max);
  return bar?.min !== undefined && bar.min < max ? { min: bar.min, max } : {};
}
