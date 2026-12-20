/** The value when it is a string, and `""` for anything else. */
export function stringOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The value when it is a finite number, and `null` for anything else, NaN and Infinity included. */
export function finiteNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Whether a stored flag is on: `true` or the text `"true"`. Anything else, `1` and `"1"` included, is off. */
export function isTrueFlag(value: unknown): boolean {
  return value === true || value === "true";
}

/** A thrown Error's message, or any other thrown value as text. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
