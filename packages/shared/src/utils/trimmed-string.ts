/** A string's trimmed text; anything that is not a string becomes `""`. */
export function trimmedStringOrEmpty(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** A string's trimmed text, or `null` when the value is not a string or holds only whitespace. */
export function trimmedStringOrNull(value: unknown): string | null {
  return trimmedStringOrEmpty(value) || null;
}
