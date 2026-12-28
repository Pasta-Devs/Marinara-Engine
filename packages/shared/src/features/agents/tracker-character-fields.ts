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
export const MAX_DEFAULT_CUSTOM_FIELDS = 20;
const MAX_CUSTOM_FIELD_NAME_LENGTH = 64;

export interface CharacterTrackerFieldSettings {
  /** Built-in fields switched off, in schema order. Empty: every field on. */
  fieldsOff: CharacterTrackerField[];
  /** Custom field names a newly tracked character starts with, empty. */
  defaultCustomFields: string[];
}

/** How two field names are compared: trimmed, ignoring case. */
export function comparableFieldName(name: string): string {
  return name.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
}

/**
 * Trimmed, unique names in their order, from a list or from text with one name per line. A built-in field's name
 * (and `name`) is skipped: the tracker state other prompts read leaves such a custom field out. Persona Stats passes
 * its own field names (#10479).
 */
export function normalizeDefaultCustomFieldNames(
  value: unknown,
  builtInFields: readonly string[] = CHARACTER_TRACKER_FIELDS,
): string[] {
  const entries = typeof value === "string" ? value.split("\n") : Array.isArray(value) ? value : [];
  const seen = new Set<string>(["name", ...builtInFields].map(comparableFieldName));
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

/** End index (exclusive) of a JSON string starting at `"`, or -1 if unclosed before end of line. */
function scanJsonStringEnd(text: string, start: number): number {
  for (let i = start + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") i++;
    else if (ch === '"') return i + 1;
    else if (ch === "\n") return -1;
  }
  return -1;
}

/** Skip spaces, tabs, and CR (not newlines) starting at `pos`. */
function skipHorizontalSpace(text: string, pos: number): number {
  while (pos < text.length && (text[pos] === " " || text[pos] === "\t" || text[pos] === "\r")) pos++;
  return pos;
}

/** Skip whitespace and `//` line comments starting at `pos`. */
function skipSpaceAndComments(text: string, pos: number): number {
  let i = pos;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      i++;
    } else if (ch === "/" && text[i + 1] === "/") {
      i += 2;
      while (i < text.length && text[i] !== "\n") i++;
    } else {
      break;
    }
  }
  return i;
}

/** Index of the last non-whitespace character in `text`, skipping `//` comments, or -1. */
function previousSignificantIndex(text: string): number {
  let i = text.length - 1;
  while (i >= 0) {
    const lineStart = text.lastIndexOf("\n", i) + 1;
    let commentStart = -1;
    let inString = false;
    for (let j = lineStart; j <= i; j++) {
      const ch = text[j];
      if (inString) {
        if (ch === "\\") j++;
        else if (ch === '"') inString = false;
      } else if (ch === '"') {
        inString = true;
      } else if (ch === "/" && text[j + 1] === "/") {
        commentStart = j;
        break;
      }
    }
    if (commentStart !== -1) {
      i = commentStart - 1;
      continue;
    }
    const ch = text[i]!;
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      i--;
      continue;
    }
    return i;
  }
  return -1;
}

/**
 * Scan from the start of a property's value (just after `:`) to the end of that value (exclusive).
 * Stops before `,`, an unmatched `}`/`]`, or a newline at depth 0 once the value has started.
 */
function scanPropertyValueEnd(text: string, valueStart: number): { end: number; unclosed: boolean } {
  let i = skipHorizontalSpace(text, valueStart);
  let depth = 0;
  let inString = false;
  let started = false;
  for (; i < text.length; i++) {
    const ch = text[i]!;
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      else if (ch === "\n") inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      started = true;
    } else if (ch === "/" && text[i + 1] === "/") {
      if (depth === 0) break;
      i += 2;
      while (i < text.length && text[i] !== "\n") i++;
    } else if (ch === "{" || ch === "[") {
      depth++;
      started = true;
    } else if (ch === "}" || ch === "]") {
      if (depth === 0) break;
      depth--;
    } else if (ch === "," && depth === 0) {
      break;
    } else if (ch === "\n" && depth === 0) {
      if (started) break;
    } else if (ch !== " " && ch !== "\t" && ch !== "\r") {
      started = true;
    }
  }
  if (depth > 0) return { end: i, unclosed: true };
  let end = i;
  while (end > valueStart && (text[end - 1] === " " || text[end - 1] === "\t" || text[end - 1] === "\r")) end--;
  return { end, unclosed: false };
}

/**
 * The tracker's prompt without the output-schema entries of switched-off fields: each entry that starts with the
 * field's JSON key, such as `"thoughts": "string|null — …",`, through the end of its value (including multi-line
 * nested brackets) while keeping adjacent enabled properties and enclosing braces intact. A comma left before a
 * closing brace goes too.
 */
export function removeCharacterTrackerFieldsFromPrompt(template: string, fieldsOff: readonly string[]): string {
  if (fieldsOff.length === 0) return template;
  const off = new Set(fieldsOff);
  let out = "";
  let i = 0;
  while (i < template.length) {
    const ch = template[i]!;
    if (ch === "/" && template[i + 1] === "/") {
      const nl = template.indexOf("\n", i);
      const end = nl === -1 ? template.length : nl + 1;
      out += template.slice(i, end);
      i = end;
      continue;
    }
    if (ch !== '"') {
      out += ch;
      i++;
      continue;
    }
    const strEnd = scanJsonStringEnd(template, i);
    if (strEnd === -1) {
      out += ch;
      i++;
      continue;
    }
    const key = template.slice(i + 1, strEnd - 1);
    const afterKey = skipHorizontalSpace(template, strEnd);
    const prevIdx = previousSignificantIndex(out);
    const prevChar = prevIdx === -1 ? "" : out[prevIdx]!;
    const precededByDelimiterOrLineStart =
      prevIdx === -1 || prevChar === "{" || prevChar === "," || out.slice(prevIdx + 1).includes("\n");
    if (!off.has(key) || template[afterKey] !== ":" || !precededByDelimiterOrLineStart) {
      out += template.slice(i, strEnd);
      i = strEnd;
      continue;
    }

    const { end: valueEnd, unclosed } = scanPropertyValueEnd(template, afterKey + 1);
    const lastNlInOut = out.lastIndexOf("\n");
    const onlyHorizontalBeforeOnLine = /^[ \t\r]*$/u.test(out.slice(lastNlInOut + 1));

    if (unclosed) {
      // An entry whose brackets never close loses only its key line, so the rest of the prompt stays.
      const nextNl = template.indexOf("\n", i);
      if (onlyHorizontalBeforeOnLine) out = out.slice(0, lastNlInOut + 1);
      i = nextNl === -1 ? template.length : nextNl + 1;
      continue;
    }

    const nextSig = skipSpaceAndComments(template, valueEnd);
    const hasTrailingComma = template[nextSig] === ",";
    const afterComma = hasTrailingComma ? nextSig + 1 : valueEnd;
    const restStart = skipHorizontalSpace(template, afterComma);
    let lineTail = restStart;
    if (template[lineTail] === "/" && template[lineTail + 1] === "/") {
      while (lineTail < template.length && template[lineTail] !== "\n") lineTail++;
    }
    const endsAtLineBreak = lineTail === template.length || template[lineTail] === "\n";

    if (hasTrailingComma) {
      if (onlyHorizontalBeforeOnLine && endsAtLineBreak) {
        out = out.slice(0, lastNlInOut + 1);
        i = lineTail < template.length ? lineTail + 1 : template.length;
      } else {
        i = restStart;
      }
      continue;
    }

    const beforeClosingBracket = template[nextSig] === "}" || template[nextSig] === "]";
    if (onlyHorizontalBeforeOnLine && endsAtLineBreak) {
      out = out.slice(0, lastNlInOut + 1);
      if (beforeClosingBracket && prevIdx !== -1 && out[prevIdx] === ",") {
        out = out.slice(0, prevIdx) + out.slice(prevIdx + 1);
      }
      i = lineTail < template.length ? lineTail + 1 : template.length;
      continue;
    }

    if (beforeClosingBracket && prevIdx !== -1 && out[prevIdx] === ",") {
      if (out.slice(prevIdx + 1).includes("\n")) {
        out = out.slice(0, prevIdx) + out.slice(prevIdx + 1);
        i = restStart;
      } else {
        out = out.slice(0, prevIdx);
        i = valueEnd;
      }
    } else {
      i = restStart;
    }
  }
  return out;
}

/** A new character's custom fields with the default names added, empty. A field it already has keeps its value. */
export function addDefaultCustomFields(customFields: unknown, names: readonly string[]): Record<string, unknown> {
  const fields: Record<string, unknown> =
    customFields && typeof customFields === "object" && !Array.isArray(customFields)
      ? { ...(customFields as Record<string, unknown>) }
      : {};
  const present = new Set(Object.keys(fields).map(comparableFieldName));
  for (const name of names) {
    const key = comparableFieldName(name);
    if (!key || present.has(key)) continue;
    present.add(key);
    Object.defineProperty(fields, name, { value: "", writable: true, enumerable: true, configurable: true });
  }
  return fields;
}
