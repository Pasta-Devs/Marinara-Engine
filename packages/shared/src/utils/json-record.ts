export function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** The value when it is a plain object (not null or an array), otherwise `{}`. */
export function recordOrEmpty(value: unknown): Record<string, unknown> {
  return isJsonRecord(value) ? value : {};
}

/** The value when it is a plain object (not null or an array), otherwise `null`. */
export function recordOrNull(value: unknown): Record<string, unknown> | null {
  return isJsonRecord(value) ? value : null;
}
