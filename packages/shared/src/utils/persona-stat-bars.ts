import type { PersonaStatBar, PersonaStatBarDirection } from "../types/persona.js";
import { clamp } from "./clamp.js";
import { personaStatComparableName } from "./tracker-updates.js";

// The optional parts of a persona's status bar stay on the card. A chat's saved rows are name, value, max and
// color, and whoever needs the rest looks it up here by the row's name.

export const PERSONA_STAT_TRACKING_NOTE_MAX = 2000;

const DIRECTIONS: readonly PersonaStatBarDirection[] = ["low_bad", "high_bad", "neutral"];
/** The parts only the card knows. */
export const PERSONA_STAT_BAR_PARTS = ["min", "direction", "trackingNote"] as const;
export type PersonaStatBarPart = (typeof PERSONA_STAT_BAR_PARTS)[number];

type StatRow = Pick<PersonaStatBar, "name" | "value" | "max" | "color">;

function boundedText(value: unknown, max: number): string | undefined {
  return typeof value === "string" ? value.slice(0, max) : undefined;
}

/** The bar as it is, less an optional part that can't be used. A bar without those parts comes back unchanged. */
export function normalizePersonaStatBarParts<T extends PersonaStatBar>(bar: T): T {
  if (!PERSONA_STAT_BAR_PARTS.some((part) => part in bar)) return bar;
  const { min, direction, trackingNote } = bar as Record<string, unknown> & PersonaStatBar;
  const parts: Pick<PersonaStatBar, PersonaStatBarPart> = {
    min: Number.isFinite(min) && min! < bar.max ? min : undefined,
    direction: DIRECTIONS.find((known) => known === direction),
    trackingNote: boundedText(trackingNote, PERSONA_STAT_TRACKING_NOTE_MAX),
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

/** How full a bar or gauge is, 0 to 100. */
export function statFillPercent(value: number, max: number, min = 0): number {
  return max > min ? clamp(((value - min) / (max - min)) * 100, 0, 100) : 0;
}
