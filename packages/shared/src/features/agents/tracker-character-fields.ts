/**
 * Character Tracker fields (#10266). The built-in fields the tracker fills for every character can be switched off,
 * and newly tracked characters can start with custom fields. Both are global settings of the built-in Character
 * Tracker, saved with its other settings.
 *
 * A field switched off leaves the tracker's prompt (its line in the output schema), is not saved from the tracker's
 * reply, and is left out of the tracker state other prompts read and off the character cards. Values saved before stay
 * in the snapshots, so switching the field back on shows them again.
 */
import { parseAgentSettingsRecord } from "../../types/agent.js";
import { isTrackerRowsUpdate } from "../../utils/tracker-updates.js";

/** The per-character fields of the tracker's output schema, in its order. Identity and custom fields always stay. */
export const CHARACTER_TRACKER_FIELDS = ["emoji", "mood", "appearance", "outfit", "thoughts", "stats"] as const;
export type CharacterTrackerField = (typeof CHARACTER_TRACKER_FIELDS)[number];

const FIELDS_OFF_SETTING = "characterFieldsOff";
const DEFAULT_CUSTOM_FIELDS_SETTING = "defaultCustomFields";
const MAX_DEFAULT_CUSTOM_FIELDS = 20;
const MAX_CUSTOM_FIELD_NAME_LENGTH = 64;

export interface CharacterTrackerFieldSettings {
  /** Built-in fields switched off, in schema order. Empty: every field on. */
  fieldsOff: CharacterTrackerField[];
  /** Custom field names a newly tracked character starts with, empty. */
  defaultCustomFields: string[];
}

function comparableFieldName(name: string): string {
  return name.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
}

/**
 * Trimmed, unique names in their order, from a list or from text with one name per line. A built-in field's name
 * (and `name`) is skipped: the tracker state other prompts read leaves such a custom field out.
 */
export function normalizeDefaultCustomFieldNames(value: unknown): string[] {
  const entries = typeof value === "string" ? value.split("\n") : Array.isArray(value) ? value : [];
  const seen = new Set<string>(["name", ...CHARACTER_TRACKER_FIELDS]);
  const names: string[] = [];
  for (const entry of entries) {
    if (typeof entry !== "string") continue;
    const name = entry.trim().slice(0, MAX_CUSTOM_FIELD_NAME_LENGTH).trim();
    const key = comparableFieldName(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
    if (names.length >= MAX_DEFAULT_CUSTOM_FIELDS) break;
  }
  return names;
}

export function resolveCharacterTrackerFieldSettings(settings: unknown): CharacterTrackerFieldSettings {
  const record = parseAgentSettingsRecord(settings);
  const stored = record[FIELDS_OFF_SETTING];
  return {
    fieldsOff: Array.isArray(stored) ? CHARACTER_TRACKER_FIELDS.filter((field) => stored.includes(field)) : [],
    defaultCustomFields: normalizeDefaultCustomFieldNames(record[DEFAULT_CUSTOM_FIELDS_SETTING]),
  };
}

/** Saved settings keep only what differs from the defaults: every field on and no default custom fields. */
export function serializeCharacterTrackerFieldSettings(value: {
  fieldsOff: readonly string[];
  defaultCustomFields: unknown;
}): Record<string, unknown> {
  const fieldsOff = CHARACTER_TRACKER_FIELDS.filter((field) => value.fieldsOff.includes(field));
  const defaultCustomFields = normalizeDefaultCustomFieldNames(value.defaultCustomFields);
  return {
    ...(fieldsOff.length > 0 ? { [FIELDS_OFF_SETTING]: fieldsOff } : {}),
    ...(defaultCustomFields.length > 0 ? { [DEFAULT_CUSTOM_FIELDS_SETTING]: defaultCustomFields } : {}),
  };
}

function withoutFields(row: unknown, fieldsOff: readonly string[]): unknown {
  if (!row || typeof row !== "object" || Array.isArray(row) || !fieldsOff.some((field) => field in row)) return row;
  const next = { ...(row as Record<string, unknown>) };
  for (const field of fieldsOff) delete next[field];
  return next;
}

/** Character rows without the switched-off fields: a list, or an incremental `{ updates, removed }` reply. */
export function omitCharacterTrackerFields<T>(presentCharacters: T, fieldsOff: readonly string[]): T {
  if (fieldsOff.length === 0) return presentCharacters;
  if (Array.isArray(presentCharacters)) {
    return presentCharacters.map((row) => withoutFields(row, fieldsOff)) as T;
  }
  if (isTrackerRowsUpdate(presentCharacters) && Array.isArray(presentCharacters.updates)) {
    return {
      ...presentCharacters,
      updates: presentCharacters.updates.map((row) => withoutFields(row, fieldsOff)),
    } as T;
  }
  return presentCharacters;
}

/** Net `{`/`[` minus `}`/`]` on a line, outside JSON strings. */
function bracketDepth(line: string): number {
  let depth = 0;
  let inString = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (inString) {
      if (char === "\\") index++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") depth--;
  }
  return depth;
}

const BLANK_OR_COMMENT_LINE = /^\s*(?:\/\/.*)?$/u;

/**
 * The tracker's prompt without the output-schema entries of switched-off fields: each entry that starts with the
 * field's JSON key, such as `"thoughts": "string|null — …",`, through the line that closes its brackets when it spans
 * several. Nothing else changes, so a custom prompt that still names the field keeps working; the field is just not
 * asked for or saved. A comma left before a closing brace goes too.
 */
export function removeCharacterTrackerFieldsFromPrompt(template: string, fieldsOff: readonly string[]): string {
  if (fieldsOff.length === 0) return template;
  const fieldLine = new RegExp(`^\\s*"(?:${fieldsOff.join("|")})"\\s*:`, "u");
  const lines = template.split("\n");
  const kept: string[] = [];
  let afterRemoved = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (fieldLine.test(line)) {
      let depth = bracketDepth(line);
      let end = index;
      while (depth > 0 && end + 1 < lines.length) depth += bracketDepth(lines[++end]!);
      // An entry whose brackets never close loses only its key line, so the rest of the prompt stays.
      if (depth <= 0) index = end;
      afterRemoved = true;
      continue;
    }
    if (afterRemoved && /^\s*[}\]]/u.test(line)) {
      let last = kept.length - 1;
      while (last >= 0 && BLANK_OR_COMMENT_LINE.test(kept[last]!)) last--;
      if (last >= 0) kept[last] = kept[last]!.replace(/,(\s*)$/u, "$1");
    }
    if (!BLANK_OR_COMMENT_LINE.test(line)) afterRemoved = false;
    kept.push(line);
  }
  return kept.join("\n");
}

/** A new character's custom fields with the default names added, empty. A field it already has keeps its value. */
export function addDefaultCustomFields(customFields: unknown, names: readonly string[]): Record<string, unknown> {
  const fields: Record<string, unknown> =
    customFields && typeof customFields === "object" && !Array.isArray(customFields)
      ? { ...(customFields as Record<string, unknown>) }
      : {};
  const present = new Set(Object.keys(fields).map(comparableFieldName));
  for (const name of names) {
    if (!present.has(comparableFieldName(name))) fields[name] = "";
  }
  return fields;
}
