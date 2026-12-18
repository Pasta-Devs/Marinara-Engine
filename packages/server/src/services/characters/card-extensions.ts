// What a card save may store in its extensions, and the form it stores them in (#10015, #10321): the persona route's
// checks applied to both libraries, tracker-card colours and portrait framing, and the character-sheet picture a save
// may point at. Moved out of routes/characters.routes.ts (#10605); nothing here reads a request or touches a file.
import { z } from "zod";
import {
  canonicalizeLegacyPersonaInput,
  personaLocalPaintSchema,
  cardPersonaStatsSchema,
  rpgStatsSchema,
  normalizeNameAliases,
  personaUpdateInputSchema,
  avatarCropSchema,
  normalizeTrackerCardColorConfig,
  trackerCardColorConfigSchema,
} from "@marinara-engine/shared";
import { parseJsonRecord } from "../../utils/large-json.js";

// Exactly { mode: "chat" } is the bare-chat clear sentinel: it clears paint/stat-icon state while preserving stored portrait framing.
export function isTrackerCardClear(value: unknown): boolean {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    (value as Record<string, unknown>).mode === "chat"
  );
}

const TRACKER_CARD_PAINT_FIELDS = [
  "mode",
  "displayEnabled",
  "nameColor",
  "nameColorOpacity",
  "accentEnabled",
  "dialogueColor",
  "dialogueColorOpacity",
  "surfaceEnabled",
  "boxColor",
  "boxColorOpacity",
  "tintIntensity",
  "materialBrightness",
  "glowIntensity",
  "contrastIntensity",
  "portraitStageBackground",
] as const;

function applyPersonaTrackerCardPaint(currentValue: unknown, paint: Record<string, unknown>) {
  const current = normalizeTrackerCardColorConfig(parseJsonRecord(currentValue));
  const next: Record<string, unknown> = { ...current, ...paint };
  for (const key of TRACKER_CARD_PAINT_FIELDS) if (!Object.hasOwn(paint, key)) delete next[key];
  for (const key of ["portraitFocusX", "portraitFocusY", "portraitZoom", "statIcons"] as const) {
    if (Object.hasOwn(current, key)) next[key] = current[key];
    else delete next[key];
  }
  return normalizeTrackerCardColorConfig(next);
}

export function mergePersonaTrackerCardColors(currentValue: unknown, patch: Record<string, unknown>) {
  const current = parseJsonRecord(currentValue),
    next = { ...current, ...patch };
  for (const key of ["portraitFocusX", "portraitFocusY", "portraitZoom"] as const) {
    if (Object.hasOwn(current, key)) next[key] = current[key];
    else delete next[key];
  }
  return next;
}

/** Optional texts a blank clears instead of storing `""`, as the persona route always did. */
const BLANK_CLEARED_CARD_TEXTS = ["phoneticName", "publicFace", "convoDisplayName", "aboutMe"] as const;
const TRACKER_CARD_PORTRAIT_FIELDS = ["portraitFocusX", "portraitFocusY", "portraitZoom"] as const;

/**
 * Card extensions the character schema passes through unchecked, checked with the persona schema's own definitions so
 * the card route takes exactly what the persona route took (#10321): a string, and two string arrays.
 */
const PERSONA_TYPED_CARD_EXTENSIONS = Object.entries({
  phoneticName: personaUpdateInputSchema.shape.phoneticName,
  nameAliases: personaUpdateInputSchema.shape.nameAliases,
  savedStatusOptions: personaUpdateInputSchema.shape.savedStatusOptions,
}) as Array<[string, z.ZodType]>;

/** A persona field as the persona route reads it: JSON text of an array or a tracker decoded first. */
function legacyPersonaValue(key: string, value: unknown): unknown {
  return (canonicalizeLegacyPersonaInput({ [key]: value }) as Record<string, unknown>)[key];
}

/**
 * A card write's extensions stored as the persona route stored them, for the card route's three doors (create, save,
 * avatar upload; #10321):
 * the persona-typed keys clear on `null` or `""` and are stored decoded (aliases cleaned), and tracker colours are
 * stored clamped and rounded, in the form they were sent (JSON text for a character). Only values the write changes
 * are touched, so a resave of an older card stores it as it was. Runs after `refusedCardExtensionWrite`.
 */
function canonicalCardExtensions(extensions: Record<string, unknown>, currentExtensions: unknown) {
  const current = parseJsonRecord(currentExtensions);
  const changed = (key: string) =>
    Object.hasOwn(extensions, key) && JSON.stringify(extensions[key]) !== JSON.stringify(current[key]);
  const next = { ...extensions };
  for (const [key, schema] of PERSONA_TYPED_CARD_EXTENSIONS) {
    if (!changed(key)) continue;
    if (next[key] === null || next[key] === "") {
      next[key] = undefined;
      continue;
    }
    const parsed = schema.safeParse(legacyPersonaValue(key, next[key]));
    if (parsed.success) next[key] = key === "nameAliases" ? normalizeNameAliases(parsed.data) : parsed.data;
  }
  const tracker = next.trackerCardColors;
  if (tracker !== undefined && tracker !== null && tracker !== "" && changed("trackerCardColors")) {
    const parsed = trackerCardColorConfigSchema.safeParse(legacyPersonaValue("trackerCardColors", tracker));
    if (parsed.success)
      next.trackerCardColors = typeof tracker === "string" ? JSON.stringify(parsed.data) : parsed.data;
  }
  return next;
}

/** A card's `data` with its extensions made canonical; anything else passes through. */
export function withCanonicalCardExtensions<T>(data: T, currentExtensions: unknown): T {
  const extensions = (data as { extensions?: unknown } | null | undefined)?.extensions;
  if (!extensions || typeof extensions !== "object" || Array.isArray(extensions)) return data;
  return {
    ...data,
    extensions: canonicalCardExtensions(extensions as Record<string, unknown>, currentExtensions),
  };
}

/**
 * A card save (`PATCH /characters/:id`) stored as the persona route stored it, in both libraries (#10015 D4d-2a): a
 * blank optional text clears its key (a stored `""` would count as an edit and make a version), name aliases are
 * cleaned, and tracker colours keep the stored portrait framing. Only the tracker route moves the framing; an
 * editor's copy of the colours may predate it.
 */
export function normalizedCardDataUpdate<T extends { extensions?: unknown }>(update: T, currentExtensions: unknown): T {
  if (!update.extensions || typeof update.extensions !== "object" || Array.isArray(update.extensions)) return update;
  const extensions = canonicalCardExtensions(update.extensions as Record<string, unknown>, currentExtensions);
  for (const key of BLANK_CLEARED_CARD_TEXTS) {
    const value = extensions[key];
    if (typeof value === "string" && !value.trim()) extensions[key] = undefined;
  }
  const tracker = extensions.trackerCardColors;
  if (tracker !== undefined && tracker !== null && tracker !== "") {
    const stored = parseJsonRecord(parseJsonRecord(currentExtensions).trackerCardColors);
    const next: Record<string, unknown> = { ...parseJsonRecord(tracker) };
    for (const key of TRACKER_CARD_PORTRAIT_FIELDS) {
      if (Object.hasOwn(stored, key)) next[key] = stored[key];
      else delete next[key];
    }
    extensions.trackerCardColors = typeof tracker === "string" ? JSON.stringify(next) : next;
  }
  return { ...update, extensions };
}

export function buildTrackerCardPortraitClear(currentValue: unknown): Record<string, unknown> {
  const current = normalizeTrackerCardColorConfig(currentValue),
    result: Record<string, unknown> = { mode: "chat" };
  for (const key of ["portraitFocusX", "portraitFocusY", "portraitZoom"] as const)
    if (Object.hasOwn(current, key)) result[key] = current[key];
  return result;
}

/** The card paint keys checked like a persona's: one solid colour or one local gradient, never `url(…)` and the like. */
const CARD_PAINT_KEYS = ["nameColor", "dialogueColor", "boxColor"] as const;

function decodedJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return Symbol.for("invalid-json");
  }
}

/**
 * Why a card may not store this extensions patch, or null when it may. Only values the patch changes are checked, so a
 * card whose stored value predates the check can still be saved whole; `null` and `""` clear. Applies to both
 * libraries: persona colours were always checked, character colours now are too.
 */
export function refusedCardExtensionWrite(currentValue: unknown, patchValue: unknown): string | null {
  const patch = parseJsonRecord(patchValue);
  const current = parseJsonRecord(currentValue);
  const changed = (key: string) =>
    Object.hasOwn(patch, key) &&
    patch[key] !== null &&
    patch[key] !== "" &&
    JSON.stringify(patch[key]) !== JSON.stringify(current[key]);
  for (const key of CARD_PAINT_KEYS) {
    if (changed(key) && !personaLocalPaintSchema.safeParse(patch[key]).success) {
      return `${key} must be a solid color or one local gradient`;
    }
  }
  if (
    changed("trackerCardColors") &&
    !trackerCardColorConfigSchema.safeParse(legacyPersonaValue("trackerCardColors", patch.trackerCardColors)).success
  ) {
    return "trackerCardColors contains invalid values";
  }
  if (changed("avatarCrop") && !avatarCropSchema.safeParse(decodedJson(patch.avatarCrop)).success) {
    return "avatarCrop is not a valid crop";
  }
  // On a create too, as `POST /personas` checked them (#10321).
  for (const [key, schema] of PERSONA_TYPED_CARD_EXTENSIONS) {
    const parsed = changed(key) ? schema.safeParse(legacyPersonaValue(key, patch[key])) : null;
    if (parsed && !parsed.success) return issueMessage(key, parsed.error);
  }
  // Checked as the persona route checks them (#10015 D4d-2a): the persona editor saves through this route too. Only
  // on a save to an existing card, so a create or import keeps taking the stats an older card carries.
  if (currentValue === undefined) return null;
  const personaStats = changed("personaStats") ? cardPersonaStatsSchema.safeParse(patch.personaStats) : null;
  if (personaStats && !personaStats.success) return issueMessage("personaStats", personaStats.error);
  const rpgStats = changed("rpgStats") ? rpgStatsSchema.safeParse(patch.rpgStats) : null;
  if (rpgStats && !rpgStats.success) return issueMessage("rpgStats", rpgStats.error);
  return null;
}

/** "rpgStats.hp.value: Value cannot exceed maximum": the first issue, with its path. */
function issueMessage(key: string, error: { issues: Array<{ path: PropertyKey[]; message: string }> }) {
  const issue = error.issues[0];
  return issue ? [[key, ...issue.path.map(String)].join("."), issue.message].join(": ") : `${key} is not valid`;
}

export type TrackerCardColorsWrite = { paint: Record<string, unknown> } | { portrait: Record<string, unknown> };

/** A tracker-card colours request: exactly one of `paint` (the colours) or `portrait` (the framing). */
export function parseTrackerCardColorsWrite(
  body: unknown,
): TrackerCardColorsWrite | { error: string; issues?: unknown } {
  const record = (body ?? {}) as { paint?: unknown; portrait?: unknown };
  const hasPaint = record.paint !== undefined,
    hasPortrait = record.portrait !== undefined;
  if (hasPaint === hasPortrait) return { error: "Provide exactly one tracker-card paint or portrait update" };
  if (hasPaint) {
    if (!record.paint || typeof record.paint !== "object" || Array.isArray(record.paint))
      return { error: "Tracker-card paint must be a JSON object" };
    const parsed = trackerCardColorConfigSchema.safeParse(record.paint);
    if (!parsed.success) return { error: "Tracker-card paint contains invalid values", issues: parsed.error.issues };
    return { paint: parsed.data as Record<string, unknown> };
  }
  if (!record.portrait || typeof record.portrait !== "object" || Array.isArray(record.portrait))
    return { error: "Tracker-card portrait values must be finite numbers" };
  const parsed = trackerCardColorConfigSchema.safeParse(record.portrait);
  if (
    !parsed.success ||
    parsed.data.portraitFocusX === undefined ||
    parsed.data.portraitFocusY === undefined ||
    parsed.data.portraitZoom === undefined
  ) {
    return {
      error: "Tracker-card portrait contains invalid values",
      ...(parsed.success ? {} : { issues: parsed.error.issues }),
    };
  }
  return {
    portrait: {
      portraitFocusX: parsed.data.portraitFocusX,
      portraitFocusY: parsed.data.portraitFocusY,
      portraitZoom: parsed.data.portraitZoom,
    },
  };
}

/** The stored tracker-card colours after a paint or portrait write (either stored shape in). */
export function applyTrackerCardColorsWrite(currentValue: unknown, write: TrackerCardColorsWrite) {
  return "paint" in write
    ? applyPersonaTrackerCardPaint(currentValue, write.paint)
    : normalizeTrackerCardColorConfig({ ...parseJsonRecord(currentValue), ...write.portrait });
}

export async function validateCharacterGalleryReferences<T extends Record<string, unknown>>(
  characterId: string,
  characterDataUpdate: T,
  getGalleryImage: (imageId: string) => Promise<{ characterId: string } | null>,
): Promise<T> {
  const extensions = parseJsonRecord(characterDataUpdate.extensions);
  if (!Object.hasOwn(extensions, "characterSheetImageId")) return characterDataUpdate;

  const selectedImageId =
    typeof extensions.characterSheetImageId === "string" ? extensions.characterSheetImageId : null;
  const selectedImage = selectedImageId ? await getGalleryImage(selectedImageId) : null;
  if (selectedImage?.characterId === characterId) return characterDataUpdate;

  return {
    ...characterDataUpdate,
    extensions: {
      ...extensions,
      characterSheetImageId: null,
      useCharacterSheetAsReference: false,
    },
  };
}
