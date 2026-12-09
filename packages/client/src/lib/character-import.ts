import { api } from "./api-client";
import type { CharacterData } from "@marinara-engine/shared";
import type { CardUpdateMatch } from "../components/characters/CardUpdateChoices";

// The server takes a native .marinara.json as a JSON request up to 256 MiB (IMPORT_BODY_LIMIT_BYTES), less
// headroom for the fields sent with it. A bigger export, such as a character with a large gallery, is
// uploaded as a file instead; the server reads it in pieces.
const NATIVE_JSON_REQUEST_MAX_BYTES = 255 * 1024 * 1024;

/**
 * A JSON object too large to send as a JSON request. Only a Marinara export gets that big, and its "type" field may not
 * come first if another tool re-saved it, so any object goes to the upload route, which rejects a non-Marinara file.
 */
export async function isOversizedMarinaraJson(file: File): Promise<boolean> {
  if (file.size <= NATIVE_JSON_REQUEST_MAX_BYTES) return false;
  return /^\uFEFF?\s*\{/.test(await file.slice(0, 256).text());
}

export interface EmbeddedLorebookImportPreview {
  filename: string;
  success: boolean;
  name?: string;
  hasEmbeddedLorebook: boolean;
  embeddedLorebookEntries: number;
  /** The lorebook the import will make. */
  embeddedLorebookName?: string;
  error?: string;
}

export interface CharacterCardDetailFields {
  description?: string;
  personality?: string;
  scenario?: string;
  firstMessage?: string;
  exampleDialogs?: string;
  alternateGreetings?: string[];
  creatorNotes?: string;
  systemPrompt?: string;
  postHistoryInstructions?: string;
  characterVersion?: string;
  hasLorebook?: boolean;
  embeddedLorebook?: unknown;
  extensions?: Record<string, unknown>;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function optionalStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const strings = value.filter((item): item is string => typeof item === "string");
  return strings.length > 0 ? strings : undefined;
}

function optionalRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

export function readCharacterCardData(raw: Record<string, unknown>): Record<string, unknown> {
  if (
    (raw.spec === "chara_card_v2" || raw.spec === "chara_card_v3") &&
    raw.data &&
    typeof raw.data === "object" &&
    !Array.isArray(raw.data)
  ) {
    return raw.data as Record<string, unknown>;
  }
  return raw;
}

const CHARACTER_CARD_STRING_FIELDS = [
  "description",
  "personality",
  "scenario",
  "first_mes",
  "mes_example",
  "creator_notes",
  "system_prompt",
  "post_history_instructions",
  "creator",
  "character_version",
] as const;

const LEGACY_CHARACTER_CARD_FIELDS: Partial<Record<(typeof CHARACTER_CARD_STRING_FIELDS)[number], readonly string[]>> =
  {
    description: ["char_persona"],
    scenario: ["world_scenario"],
    first_mes: ["char_greeting"],
    mes_example: ["example_dialogue"],
  } as const;

function firstPresentValue(source: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    if (Object.hasOwn(source, key)) return source[key];
  }
  return undefined;
}

/** Merge only fields explicitly carried by a replacement character-card image. */
export function mergeEmbeddedCharacterCardFields(
  current: CharacterData,
  raw: Record<string, unknown>,
): CharacterData | null {
  const data = readCharacterCardData(raw);
  const next: CharacterData = { ...current, extensions: { ...current.extensions } };
  let foundField = false;

  const name = firstPresentValue(data, ["name", "char_name"]);
  if (typeof name === "string" && name.trim()) {
    next.name = name;
    foundField = true;
  }

  for (const field of CHARACTER_CARD_STRING_FIELDS) {
    const value = firstPresentValue(data, [field, ...(LEGACY_CHARACTER_CARD_FIELDS[field] ?? [])]);
    if (typeof value !== "string") continue;
    next[field] = value;
    foundField = true;
  }

  if (Object.hasOwn(data, "tags") && Array.isArray(data.tags)) {
    next.tags = data.tags.filter((tag): tag is string => typeof tag === "string");
    foundField = true;
  }
  if (Object.hasOwn(data, "alternate_greetings") && Array.isArray(data.alternate_greetings)) {
    next.alternate_greetings = data.alternate_greetings.filter(
      (greeting): greeting is string => typeof greeting === "string",
    );
    foundField = true;
  }

  const extensions = optionalRecord(data.extensions);
  for (const field of ["backstory", "appearance", "world"] as const) {
    if (!Object.hasOwn(extensions ?? {}, field) || typeof extensions?.[field] !== "string") continue;
    next.extensions[field] = extensions[field];
    foundField = true;
  }
  const depthPrompt = optionalRecord(extensions?.depth_prompt);
  if (Object.hasOwn(extensions ?? {}, "depth_prompt") && depthPrompt) {
    next.extensions.depth_prompt = {
      ...current.extensions.depth_prompt,
      ...depthPrompt,
    } as CharacterData["extensions"]["depth_prompt"];
    foundField = true;
  }

  return foundField ? next : null;
}

/** A card field an embedded card can change, in the order the editor shows them. */
export type EmbeddedCardField =
  | "name"
  | (typeof CHARACTER_CARD_STRING_FIELDS)[number]
  | "tags"
  | "alternate_greetings"
  | "backstory"
  | "appearance"
  | "world"
  | "depth_prompt";

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * The fields applying an image's embedded card would actually change (empty when it matches the character, so
 * re-uploading a card's own picture needs no question). Uses the same rules as `mergeEmbeddedCharacterCardFields`,
 * except tags: the card update adds the card's tags to yours instead of replacing them.
 */
export function listEmbeddedCardChanges(current: CharacterData, raw: Record<string, unknown>): EmbeddedCardField[] {
  const next = mergeEmbeddedCharacterCardFields(current, raw);
  if (!next) return [];
  const changed: EmbeddedCardField[] = [];
  for (const field of ["name", ...CHARACTER_CARD_STRING_FIELDS] as const) {
    if (!sameValue(current[field], next[field])) changed.push(field);
  }
  // The card update keeps your own tags and adds the card's, so only a tag you don't have yet is a change.
  if (next.tags.some((tag) => !current.tags.includes(tag))) changed.push("tags");
  if (!sameValue(current.alternate_greetings, next.alternate_greetings)) changed.push("alternate_greetings");
  for (const field of ["backstory", "appearance", "world", "depth_prompt"] as const) {
    if (!sameValue(current.extensions[field], next.extensions[field])) changed.push(field);
  }
  return changed;
}

export function readCharacterCardDetailFields(raw: Record<string, unknown>): CharacterCardDetailFields | null {
  const data = readCharacterCardData(raw);
  const embeddedLorebook = data.character_book;
  const detail: CharacterCardDetailFields = {
    description: optionalString(data.description),
    personality: optionalString(data.personality),
    scenario: optionalString(data.scenario),
    firstMessage: optionalString(data.first_mes),
    exampleDialogs: optionalString(data.mes_example),
    alternateGreetings: optionalStringArray(data.alternate_greetings),
    creatorNotes: optionalString(data.creator_notes),
    systemPrompt: optionalString(data.system_prompt),
    postHistoryInstructions: optionalString(data.post_history_instructions),
    characterVersion: optionalString(data.character_version),
    hasLorebook: hasLorebookEntries(embeddedLorebook),
    embeddedLorebook,
    extensions: optionalRecord(data.extensions),
  };

  return Object.values(detail).some((value) => value !== undefined && value !== false) ? detail : null;
}

export function countLorebookEntries(value: unknown): number {
  if (!value || typeof value !== "object") return 0;
  const entries = (value as Record<string, unknown>).entries;
  if (Array.isArray(entries)) return entries.length;
  if (entries && typeof entries === "object") return Object.keys(entries).length;
  return 0;
}

export function hasLorebookEntries(value: unknown): boolean {
  return countLorebookEntries(value) > 0;
}

export function readEmbeddedLorebookFromCharacterPayload(raw: Record<string, unknown>): unknown {
  return readCharacterCardData(raw).character_book;
}

/** One file's inspection: its embedded lorebook and the characters it may be a newer release of. */
export interface CharacterFileInspection extends EmbeddedLorebookImportPreview {
  creator?: string;
  version?: string;
  matches?: CardUpdateMatch[];
}

/** Matches `MAX_BATCH_IMPORT_FILES` on `/import/st-character/inspect` and `/import/st-character/batch`. */
export const MAX_CHARACTER_IMPORT_BATCH_FILES = 128;

/** Inspect card files before importing, in the order given, chunked within the server's file limit. */
export async function inspectCharacterFiles(
  files: File[],
  library?: "character" | "persona",
): Promise<CharacterFileInspection[]> {
  if (files.length === 0) return [];

  const endpoint = library ? `/import/st-character/inspect?library=${library}` : "/import/st-character/inspect";
  const allResults: CharacterFileInspection[] = [];
  for (let offset = 0; offset < files.length; offset += MAX_CHARACTER_IMPORT_BATCH_FILES) {
    const chunk = files.slice(offset, offset + MAX_CHARACTER_IMPORT_BATCH_FILES);
    const form = new FormData();
    for (const file of chunk) {
      form.append("files", file);
    }
    const result = await api.upload<{
      success: boolean;
      results: CharacterFileInspection[];
    }>(endpoint, form);
    allResults.push(...result.results);
  }
  return allResults;
}

export async function inspectCharacterFilesForEmbeddedLorebooks(
  files: File[],
): Promise<EmbeddedLorebookImportPreview[]> {
  return (await inspectCharacterFiles(files)).filter((item) => item.success && item.hasEmbeddedLorebook);
}
