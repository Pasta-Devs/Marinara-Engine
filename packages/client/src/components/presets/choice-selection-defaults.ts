import type { ChoiceDisplayMode, ChoiceOption, ChoiceOptionSort } from "@marinara-engine/shared";
import { matchChoiceValue } from "@marinara-engine/shared";

// The choices a preset's story questions start on, and the ratings remembered on this device.

export interface VariableData {
  id: string;
  variableName: string;
  question: string;
  options: ChoiceOption[];
  multiSelect: boolean;
  randomPick: boolean;
  displayMode: ChoiceDisplayMode;
  optionSort: ChoiceOptionSort;
}

export function sanitizeChoiceSelection(
  variable: VariableData,
  selection: string | string[] | undefined,
): string | string[] | undefined {
  const validValues = new Set(variable.options.map((opt) => opt.value));
  const candidates = Array.isArray(selection) ? selection : typeof selection === "string" ? [selection] : [];

  // A stored pick made before a bundled option was reworded still selects that option.
  const matched = candidates.flatMap((value) => {
    const match = matchChoiceValue(value, validValues);
    return match === undefined ? [] : [match];
  });

  if (variable.multiSelect) {
    return matched.filter((value, index) => matched.indexOf(value) === index);
  }

  return matched[0];
}

/** A content-rating question (an NSFW option next to a SFW one). A new chat asks it rather than preselecting either. */
export function isContentRatingVariable(variable: VariableData): boolean {
  if (variable.multiSelect || variable.randomPick) return false;
  const labels = variable.options.map((opt) => `${opt.label ?? ""} ${opt.value ?? ""}`);
  return labels.some((label) => /\bNSFW\b/i.test(label)) && labels.some((label) => /\bSFW\b/i.test(label));
}

/** The stock preset's "The AI plays" question. */
export const STOCK_ROLE_QUESTION = "Choose what you want the model to be.";

/**
 * "Remember these choices" with a content rating picked: the next new chat on this device starts with that rating
 * instead of asking again. The preset's shipped default choices carry a rating too, which must never be picked for
 * someone, so only a rating the person chose (marked here) is reused.
 */
const REMEMBERED_RATING_KEY = "marinara-setup-rating-remembered:";

export function readRememberedRating(presetId: string | null): boolean {
  if (!presetId) return false;
  try {
    return localStorage.getItem(REMEMBERED_RATING_KEY + presetId) === "1";
  } catch {
    return false;
  }
}

export function writeRememberedRating(
  presetId: string,
  variables: VariableData[],
  selections: Record<string, unknown>,
) {
  const rating = variables.find(isContentRatingVariable);
  if (!rating || typeof selections[rating.variableName] !== "string" || !selections[rating.variableName]) return;
  try {
    localStorage.setItem(REMEMBERED_RATING_KEY + presetId, "1");
  } catch {
    /* private mode: it asks again next time */
  }
}

/**
 * The content rating the person picked when they last started a roleplay with this preset, on this device. A new
 * setup starts on it instead of asking every time (panel p1-05). It is always a rating they chose themselves, never
 * the preset's shipped default.
 */
const LAST_RATING_KEY = "marinara-setup-last-rating:";

export function readLastRating(presetId: string | null): string | null {
  if (!presetId) return null;
  try {
    return localStorage.getItem(LAST_RATING_KEY + presetId);
  } catch {
    return null;
  }
}

export function writeLastRating(presetId: string, variables: VariableData[], selections: Record<string, unknown>) {
  const rating = variables.find(isContentRatingVariable);
  const value = rating ? selections[rating.variableName] : undefined;
  if (typeof value !== "string" || !value) return;
  try {
    localStorage.setItem(LAST_RATING_KEY + presetId, value);
  } catch {
    /* private mode: it asks again next time */
  }
}

export function buildBaseSelections(
  variables: VariableData[],
  existingChoices: Record<string, string | string[]>,
  defaultChoices: Record<string, string | string[]>,
  fallbackSelections: Record<string, string | string[]>,
  /** The person chose the saved rating ("Remember these choices"), so it may be reused. */
  ratingRemembered = false,
  /**
   * A new roleplay's character count (the setup page only): with none picked yet or one, the stock "The AI plays"
   * starts on Roleplayer, the Roleplay mode's own role, rather than Game Master (panel p1-05).
   */
  characterCount?: number,
  /** The rating the person picked when they last started a roleplay with this preset. */
  lastRating?: string | null,
): Record<string, string | string[]> {
  const initial: Record<string, string | string[]> = {};
  for (const v of variables) {
    const existing = existingChoices[v.variableName];
    const saved = defaultChoices[v.variableName];
    const roleplayer =
      characterCount !== undefined && characterCount <= 1 && v.question === STOCK_ROLE_QUESTION
        ? v.options.find((opt) => opt.label === "Roleplayer")?.value
        : undefined;
    if (
      existing === undefined &&
      roleplayer !== undefined &&
      (saved === undefined || sanitizeChoiceSelection(v, saved) === undefined)
    ) {
      // A roleplay with one character (or none picked yet): the AI plays the character. Game Master (runs the world
      // and everyone in it) is the start for a group, and a role the person saved as the preset's default still
      // wins (CA-8).
      initial[v.variableName] = roleplayer;
    } else if (existing !== undefined) {
      initial[v.variableName] = sanitizeChoiceSelection(v, existing) ?? fallbackSelections[v.variableName] ?? "";
    } else if (isContentRatingVariable(v) && !(ratingRemembered && saved !== undefined)) {
      // Never pick mature content for someone: they choose it themselves (Confirm waits for the pick). A rating
      // they asked to remember is theirs, so it is used (QC panel 2, D4: daily users were asked every time), and so
      // is the one they picked when they last started a roleplay with this preset (panel p1-05).
      const last = lastRating ? sanitizeChoiceSelection(v, lastRating) : undefined;
      initial[v.variableName] = typeof last === "string" ? last : "";
    } else if (saved !== undefined && !(v.randomPick && !v.multiSelect)) {
      initial[v.variableName] = sanitizeChoiceSelection(v, saved) ?? fallbackSelections[v.variableName] ?? "";
    } else if (v.multiSelect) {
      initial[v.variableName] = [];
    } else {
      initial[v.variableName] = fallbackSelections[v.variableName] ?? "";
    }
  }
  return initial;
}

/**
 * What a new chat's setup page starts from that Chat settings does not: the character count (for the stock role) and
 * the rating last picked with this preset. Chat settings (saveOnChange) shows what the chat has (panel p1-05).
 */
export function newChatStartHints(
  presetId: string | null,
  saveOnChange: boolean,
  characterCount: number | undefined,
): { characterCount: number | undefined; lastRating: string | null } {
  return saveOnChange
    ? { characterCount: undefined, lastRating: null }
    : { characterCount, lastRating: readLastRating(presetId) };
}
