import type { PersonaStatBar, PersonaStatBarDirection, PersonaStatRange } from "../types/persona.js";
import { clamp } from "./clamp.js";
import { TRACKING_NOTE_MAX } from "./custom-tracker-fields.js";
import { isJsonRecord } from "./json-record.js";
import { personaStatComparableName } from "./tracker-updates.js";

// The optional parts of a persona's status bar stay on the card. A chat's saved rows are name, value, max and
// color, and whoever needs the rest looks it up here by the row's name.

export const PERSONA_STAT_RANGES_MAX = 20;
export const PERSONA_STAT_RANGE_LABEL_MAX = 60;
export const PERSONA_STAT_RANGE_EFFECT_MAX = 2000;

const DIRECTIONS: readonly PersonaStatBarDirection[] = ["low_bad", "high_bad", "neutral"];
/** The parts only the card knows. */
export const PERSONA_STAT_BAR_PARTS = ["min", "direction", "trackingNote", "ranges"] as const;
export type PersonaStatBarPart = (typeof PERSONA_STAT_BAR_PARTS)[number];

type StatRow = Pick<PersonaStatBar, "name" | "value" | "max" | "color">;

function boundedText(value: unknown, max: number): string | undefined {
  return typeof value === "string" ? value.slice(0, max) : undefined;
}

/** A range without numbers, a label or the right order is left out; a color or effect that isn't text goes alone. */
function normalizeRanges(value: unknown): PersonaStatRange[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ranges = value.flatMap((row: unknown) => {
    if (!isJsonRecord(row) || typeof row.label !== "string") return [];
    if (!Number.isFinite(row.min) || !Number.isFinite(row.max) || (row.min as number) > (row.max as number)) return [];
    const range = { ...row, label: row.label.slice(0, PERSONA_STAT_RANGE_LABEL_MAX) } as PersonaStatRange;
    if (typeof range.color !== "string") delete range.color;
    if (typeof range.effect !== "string") delete range.effect;
    else range.effect = range.effect.slice(0, PERSONA_STAT_RANGE_EFFECT_MAX);
    return [range];
  });
  return ranges.slice(0, PERSONA_STAT_RANGES_MAX);
}

/** The bar as it is, less an optional part that can't be used. A bar without those parts comes back unchanged. */
export function normalizePersonaStatBarParts<T extends PersonaStatBar>(bar: T): T {
  if (!PERSONA_STAT_BAR_PARTS.some((part) => part in bar)) return bar;
  const { min, direction, trackingNote, ranges } = bar as Record<string, unknown> & PersonaStatBar;
  const parts: Pick<PersonaStatBar, PersonaStatBarPart> = {
    min: Number.isFinite(min) && min! < bar.max ? min : undefined,
    direction: DIRECTIONS.find((known) => known === direction),
    trackingNote: boundedText(trackingNote, TRACKING_NOTE_MAX),
    ranges: normalizeRanges(ranges),
  };
  const result = { ...bar, ...parts };
  for (const part of PERSONA_STAT_BAR_PARTS) if (result[part] === undefined) delete result[part];
  return result;
}

/** What a chat's tracker keeps of a bar: everything but the parts that belong to the card. */
export function personaStatRow<T extends StatRow>(bar: T): Omit<T, PersonaStatBarPart> {
  const row = { ...bar } as T & Partial<PersonaStatBar>;
  for (const part of PERSONA_STAT_BAR_PARTS) delete row[part];
  return row;
}

/** The card's bar behind a tracker row; the first one when names repeat. */
export function findPersonaStatBar(
  bars: readonly PersonaStatBar[] | null | undefined,
  name: unknown,
): PersonaStatBar | undefined {
  const wanted = personaStatComparableName(name);
  return wanted ? bars?.find((bar) => personaStatComparableName(bar.name) === wanted) : undefined;
}

/** The lowest value of a row: 0 unless the card sets another one below the row's own maximum. */
export function personaStatMin(bar: PersonaStatBar | undefined, max: number): number {
  return bar?.min !== undefined && bar.min < max ? bar.min : 0;
}

/** A value typed by hand stays inside a bar whose card sets a minimum. Any other bar keeps what was typed. */
export function clampEditedPersonaStat<T extends StatRow>(row: T, bar: PersonaStatBar | undefined): T {
  if (bar?.min === undefined || bar.min >= row.max) return row;
  const value = clamp(row.value, bar.min, row.max);
  return value === row.value ? row : { ...row, value };
}

/** A number rounded down to as many decimals as `like` is written with. */
function floorLike(value: number, like: number): number {
  const step = 10 ** (String(like).split(".")[1]?.length ?? 0);
  return Math.floor(value * step) / step;
}

/**
 * The range a row's value is in: the first one that holds it, so an earlier range wins an overlap. A value between two
 * ranges that touch when written (49.5 with 0-49 and 50-79) belongs to the lower one, because it is rounded down to as
 * many decimals as that range's end has. A real gap between ranges has none. A value past an end counts as that end.
 */
export function activePersonaStatRange(
  bar: PersonaStatBar | undefined,
  value: number,
  max: number,
): PersonaStatRange | undefined {
  if (!bar?.ranges?.length || !Number.isFinite(value)) return undefined;
  const inBar = clamp(value, personaStatMin(bar, max), max);
  const above = bar.ranges.filter((range) => range.min <= inBar);
  return above.find((range) => inBar <= range.max) ?? above.find((range) => floorLike(inBar, range.max) <= range.max);
}

/** How full a bar or gauge is, 0 to 100. */
export function statFillPercent(value: number, max: number, min = 0): number {
  return max > min ? clamp(((value - min) / (max - min)) * 100, 0, 100) : 0;
}
