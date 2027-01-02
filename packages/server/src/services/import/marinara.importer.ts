import { restoreSpriteCatalog } from "../sprites/sprite-catalog.js";
import { personaWriteFromEncoded } from "../personas/persona-card-storage.js";
import { discardRestoredWardrobeImages, restoreWardrobeImages } from "../lorebook/wardrobe-images.js";
import {
  decodeLorebookImages,
  saveDecodedLorebookImages,
  discardImportedLorebookImages,
} from "../lorebook/lorebook-images.js";
import {
  encodePersonaCreate,
  parseChatImageGenerationRecord,
  normalizeGalleryDescription,
  type ChatImageGenerationRecord,
  type GalleryTagKind,
  withoutScheduleRunState,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { readGalleryTagPayload } from "../image/gallery-tag-payload.js";
import { inArray } from "../../db/file-query.js";
import { characters, chats } from "../../db/schema/index.js";
import {
  canReparentFolder,
  unassignCardFieldAlternatives,
  getFolderImportEntries,
  getFolderManifestConfig,
  isJsonRecord,
  capImportedRulesetSheets,
  characterDataSchema,
  dropUnreadableOnboarding,
  ONBOARDING_MAX_QUESTIONS,
  canonicalizeLegacyPersonaInput,
  normalizeAvatarCrop,
  normalizeConvoBehavior,
  normalizePersonaStats,
  normalizePersonaStringArray,
  normalizeTrackerCardColorConfig,
  resolveScopedRegexMode,
  personaCreateInputSchema,
  lorebookFilterModeSchema,
  importRegexScriptSchema,
  MAX_FILE_SIZES,
  parseLorebookDecisionActivation,
  parseLorebookNewEntryPlacement,
  parseGamePresetStorySettings,
  parseTagList,
  withImportTags,
  type ImportTagOptions,
} from "@marinara-engine/shared";
import type {
  CharacterData,
  ExportEnvelope,
  ExportType,
  LorebookFilterMode,
  LorebookMatchingSource,
} from "@marinara-engine/shared";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { createPromptsStorage } from "../storage/prompts.storage.js";
import { createRegexScriptsStorage } from "../storage/regex-scripts.storage.js";
import { normalizeTimestampOverrides, type TimestampOverrides } from "./import-timestamps.js";
import { resolveLorebookEntryRole } from "./lorebook-role.js";
import { writeFileAtomic } from "../../platform/atomic-write.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { createFolder, pathExists } from "../../platform/import-files.js";
import { writeFileBytes } from "../../platform/files.js";
import { openMediaStore } from "../../platform/media-store.js";
import { extensionFromImageMime, isAllowedImageBuffer, resolveInside } from "../../utils/security.js";
import { logger } from "../../lib/logger.js";
import { removeUnattachedAvatarFile } from "../image/avatar-file-lifecycle.js";
import { parseStoredGenerationParameters } from "../../routes/generate/generate-route-utils.js";

function resolveNativeSelectiveLogic(value: unknown): "and" | "and_all" | "or" | "not" | "not_all" {
  return value === "and_all" || value === "or" || value === "not" || value === "not_all" ? value : "and";
}

function resolveNativePosition(value: unknown): number {
  if (typeof value === "string") {
    if (value === "after_char") return 1;
    if (value === "at_depth" || value === "depth") return 2;
    if (value === "outlet") return 7;
    return 0;
  }
  return typeof value === "number" && Number.isInteger(value) && [0, 1, 2, 7].includes(value) ? value : 0;
}

function normalizeDefaultChoices(value: unknown): Record<string, string | string[]> {
  if (!isJsonRecord(value)) return {};
  const normalized: Record<string, string | string[]> = {};
  for (const [key, choice] of Object.entries(value)) {
    if (typeof choice === "string") {
      normalized[key] = choice;
    } else if (Array.isArray(choice) && choice.every((item): item is string => typeof item === "string")) {
      normalized[key] = choice;
    }
  }
  return normalized;
}

// Decode a base64 data URL into validated image bytes. Returns null if the
// payload is missing, malformed, or not a recognized image type — so callers
// can treat optional images as "skip this one" rather than failing the whole
// import.
function decodeImageDataUrl(dataUrl: unknown): { buffer: Buffer; ext: string } | null {
  if (typeof dataUrl !== "string" || dataUrl.length === 0) return null;
  let base64 = dataUrl;
  let hintedExt = ".png";
  if (base64.startsWith("data:")) {
    const match = base64.match(/^data:image\/([\w+]+);base64,/);
    if (match?.[1]) hintedExt = `.${match[1].replace("+xml", "")}`;
    const commaIdx = base64.indexOf(",");
    if (commaIdx >= 0) base64 = base64.slice(commaIdx + 1);
  }
  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64, "base64");
  } catch {
    return null;
  }
  if (buffer.length === 0) return null;
  const info = isAllowedImageBuffer(buffer, hintedExt);
  if (!info) return null;
  return { buffer, ext: extensionFromImageMime(info.mimeType) };
}

interface SavedAvatar {
  avatarPath: string;
  filePath: string;
}

export const MAX_EMBEDDED_SPRITE_COUNT = 256;

export function embeddedSpriteSizesAreWithinLimits(byteLengths: readonly number[]): boolean {
  if (byteLengths.length > MAX_EMBEDDED_SPRITE_COUNT) return false;
  let totalBytes = 0;
  for (const byteLength of byteLengths) {
    if (!Number.isSafeInteger(byteLength) || byteLength < 0 || byteLength > MAX_FILE_SIZES.SPRITE) return false;
    totalBytes += byteLength;
    if (totalBytes > MAX_FILE_SIZES.CHARACTER_CARD) return false;
  }
  return true;
}

// Decode an `avatar` data URL carried in a native export, validate it as a
// real image, and write it under data/avatars/. The filesystem path lets a
// caller remove the file if attaching it to the imported row fails.
async function saveAvatarFromDataUrl(dataUrl: unknown, prefix: string, id: string): Promise<SavedAvatar | null> {
  if (dataUrl === undefined || dataUrl === null || dataUrl === "") return null;
  const decoded = decodeImageDataUrl(dataUrl);
  if (!decoded) {
    logger.warn("Skipped invalid %s avatar data for %s", prefix, id);
    return null;
  }
  const avatars = openMediaStore("avatars");
  const filename = `${prefix}-${id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${decoded.ext}`;
  // Atomic: a write that fails leaves nothing at the name to clean up.
  await avatars.write(filename, decoded.buffer);
  return { avatarPath: `/api/avatars/file/${filename}`, filePath: avatars.pathOf(filename) };
}

function readLinkIds(ids: unknown, legacyId: unknown): string[] {
  const listed = Array.isArray(ids) ? ids.filter((value): value is string => typeof value === "string") : [];
  if (listed.length > 0) return listed;
  return typeof legacyId === "string" ? [legacyId] : [];
}

/** The given IDs that name a row of `table` on this install, in their original order. */
async function keepLocalIds(db: DB, table: typeof characters | typeof chats, ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db.select({ id: table.id }).from(table).where(inArray(table.id, ids));
  const local = new Set(rows.map((row) => row.id));
  return ids.filter((id) => local.has(id));
}

/** The given IDs that name a card of this install filed in `library`, in their original order. */
async function keepLocalCardIds(db: DB, library: "character" | "persona", ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: characters.id, library: characters.library })
    .from(characters)
    .where(inArray(characters.id, ids));
  const local = new Set(
    rows.filter((row) => (row.library === "persona" ? "persona" : "character") === library).map((row) => row.id),
  );
  return ids.filter((id) => local.has(id));
}

function readLorebookScope(value: unknown): { mode: "all" | "disabled" | "specific"; chatIds: string[] } {
  if (!value || typeof value !== "object") return { mode: "all", chatIds: [] };
  const raw = value as Record<string, unknown>;
  const mode = raw.mode === "disabled" || raw.mode === "specific" ? raw.mode : "all";
  const chatIds = Array.isArray(raw.chatIds)
    ? raw.chatIds.filter((chatId): chatId is string => typeof chatId === "string" && chatId.trim().length > 0)
    : [];
  return { mode, chatIds: Array.from(new Set(chatIds)) };
}

// Restore sprites embedded as [{ filename, data }, ...] in a native export
// by writing each one under data/sprites/<id>/. Filenames are sanitized to
// just an expression stem + an extension matching the actual image bytes, so
// a malicious export can't traverse out of the sprites dir.
export async function restoreSprites(sprites: unknown, id: string, catalog?: unknown): Promise<void> {
  const restoreCatalog = async (restored: ReadonlyMap<string, string>) => {
    try {
      await restoreSpriteCatalog(id, catalog, restored);
    } catch (err) {
      logger.warn(err, "Could not restore optional sprite catalog for %s", id);
    }
  };
  if (sprites === undefined || sprites === null) return;
  if (!Array.isArray(sprites)) {
    logger.warn("Skipped invalid sprite collection for %s", id);
    return;
  }
  if (sprites.length === 0) {
    await restoreCatalog(new Map());
    return;
  }
  if (sprites.length > MAX_EMBEDDED_SPRITE_COUNT) {
    logger.warn("Skipped %d embedded sprites for %s; limit is %d", sprites.length, id, MAX_EMBEDDED_SPRITE_COUNT);
    return;
  }
  const prepared: Array<{
    index: number;
    rawName: string;
    decoded: NonNullable<ReturnType<typeof decodeImageDataUrl>>;
  }> = [];
  for (const [index, sprite] of sprites.entries()) {
    if (!sprite || typeof sprite !== "object") {
      logger.warn("Skipped invalid sprite entry %d for %s", index, id);
      continue;
    }
    const entry = sprite as Record<string, unknown>;
    const decoded = decodeImageDataUrl(entry.data);
    if (!decoded) {
      logger.warn("Skipped sprite %d with invalid image data for %s", index, id);
      continue;
    }
    prepared.push({
      index,
      rawName: typeof entry.filename === "string" ? entry.filename : "",
      decoded,
    });
  }
  if (prepared.length === 0) return;
  const dir = dataPath(DATA_DIR, "sprites", id);
  await createFolder(dir);
  // Track names we've already written this batch so two exported sprites
  // whose stems sanitize to the same string (e.g. "happy!" and "happy?" both
  // collapsing to "happy_") don't silently overwrite each other.
  const usedNames = new Set<string>();
  const restored = new Map<string, string>();
  for (const { decoded, index, rawName } of prepared) {
    const stem =
      rawName
        .replace(/\\/g, "/")
        .split("/")
        .pop()
        ?.replace(/\.[^.]+$/, "")
        ?.replace(/[^a-zA-Z0-9_\- ]/g, "_")
        ?.slice(0, 80) || `sprite-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let safeName = `${stem}.${decoded.ext}`;
    let suffix = 1;
    while (usedNames.has(safeName)) {
      safeName = `${stem}-${suffix}.${decoded.ext}`;
      suffix++;
    }
    usedNames.add(safeName);
    try {
      const filepath = resolveInside(dir, safeName);
      // An update re-imports into the card's own sprite folder, so this may replace a sprite it already shows.
      await writeFileAtomic(filepath, decoded.buffer);
      restored.set(rawName.replace(/\.[^.]+$/, ""), safeName.replace(/\.[^.]+$/, ""));
    } catch (err) {
      logger.warn(err, "Failed to restore sprite %d for %s", index, id);
    }
  }
  await restoreCatalog(restored);
}

// Restore gallery images embedded as
// [{ filename, data, prompt, provider, model, width, height }, ...]
// in a native character or persona export. Writes each binary under the
// owner's gallery folder and creates a matching metadata row.
/** A gallery label from an export (emoji, sticker or background), checked like a label set in the app. */
function restoredGalleryTag(entry: Record<string, unknown>): {
  customKind?: GalleryTagKind;
  customName?: string | null;
} {
  const tag = readGalleryTagPayload(
    { customKind: entry.customKind ?? null, customName: entry.customName },
    {
      allowBackground: true,
    },
  );
  if ("error" in tag || !tag.patch.customKind) return {};
  return { customKind: tag.patch.customKind, customName: tag.patch.customName };
}

async function restoreOwnerGallery(
  gallery: unknown,
  ownerId: string,
  ownerFolder: "characters" | "personas",
  createImage: (input: {
    filePath: string;
    prompt: string;
    generation?: ChatImageGenerationRecord | null;
    variantGroupId?: string | null;
    variantSelected?: number;
    createdAt?: string;
    provider: string;
    model: string;
    width?: number;
    height?: number;
    customKind?: GalleryTagKind;
    customName?: string | null;
    description?: string | null;
  }) => Promise<{ id: string } | null>,
): Promise<string | null> {
  if (!Array.isArray(gallery) || gallery.length === 0) return null;
  let characterSheetImageId: string | null = null;
  const dir = dataPath(DATA_DIR, "gallery", ownerFolder, ownerId);
  await createFolder(dir);
  for (const item of gallery) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const decoded = decodeImageDataUrl(entry.data);
    if (!decoded) continue;
    // Preserve the exported filename: portable card://self/gallery/<file>
    // references in greetings/messages key on it, so a regenerated name breaks
    // every reference after import. Sanitize the stem, always take the
    // extension from the DECODED image (never the envelope), and resolve
    // collisions (merging galleries can legitimately repeat a filename).
    const randomFilename = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${decoded.ext}`;
    let safeFilename = randomFilename();
    const originalName = typeof entry.filename === "string" ? entry.filename : "";
    const originalBase = originalName.split(/[\\/]/).pop()!;
    const originalStem = originalBase
      .replace(/\.[^.]*$/, "")
      .replace(/[^A-Za-z0-9._-]/g, "-")
      .replace(/^\.+/, "")
      // The serve and export paths reject any filename containing "..", so a
      // stem with interior dot-runs — or a trailing dot (also possible after
      // truncation), which recreates ".." once the extension is appended —
      // would be written but never readable.
      .replace(/\.{2,}/g, ".")
      .slice(0, 80)
      .replace(/\.+$/, "");
    // The extension normally comes from the DECODED image (never the envelope),
    // but uploads store ".jpeg" verbatim while extensionFromImageMime returns
    // the canonical "jpg" — the one alias in ALLOWED_GALLERY_EXTS. Keep the
    // original spelling in that case, or portable card://self refs written
    // against the exported name break on the round trip this preserves.
    const originalExt = (/\.([A-Za-z0-9]+)$/.exec(originalBase)?.[1] ?? "").toLowerCase();
    const ext = originalExt === "jpeg" && decoded.ext === "jpg" ? "jpeg" : decoded.ext;
    if (originalStem) {
      for (let attempt = 0; attempt <= 50; attempt++) {
        const candidate = attempt === 0 ? `${originalStem}.${ext}` : `${originalStem}-${attempt + 1}.${ext}`;
        // An existing name tries the next suffix.
        if (!pathExists(dataPath(DATA_DIR, "gallery", ownerFolder, ownerId, candidate))) {
          safeFilename = candidate;
          break;
        }
      }
    }
    try {
      const filepath = resolveInside(dir, safeFilename);
      await writeFileBytes(filepath, decoded.buffer);
      const restored = await createImage({
        filePath: `${ownerFolder}/${ownerId}/${safeFilename}`,
        prompt: typeof entry.prompt === "string" ? entry.prompt : "",
        generation: parseChatImageGenerationRecord(entry.generation),
        variantGroupId: typeof entry.variantGroupId === "string" ? entry.variantGroupId : null,
        variantSelected: entry.variantSelected === 1 ? 1 : 0,
        createdAt:
          typeof entry.createdAt === "string" && Number.isFinite(Date.parse(entry.createdAt))
            ? entry.createdAt
            : undefined,
        provider: typeof entry.provider === "string" ? entry.provider : "",
        model: typeof entry.model === "string" ? entry.model : "",
        width: typeof entry.width === "number" ? entry.width : undefined,
        height: typeof entry.height === "number" ? entry.height : undefined,
        ...restoredGalleryTag(entry),
        description: normalizeGalleryDescription(entry.description),
      });
      if (entry.isCharacterSheet === true && restored) characterSheetImageId = restored.id;
    } catch {
      // skip this image
    }
  }
  return characterSheetImageId;
}

function restoreCharacterGallery(
  gallery: unknown,
  characterId: string,
  galleryStorage: ReturnType<typeof createCharacterGalleryStorage>,
) {
  return restoreOwnerGallery(gallery, characterId, "characters", (input) =>
    galleryStorage.create({ characterId, ...input }),
  );
}

function restorePersonaGallery(
  gallery: unknown,
  personaId: string,
  galleryStorage: ReturnType<typeof createPersonaGalleryStorage>,
) {
  return restoreOwnerGallery(gallery, personaId, "personas", (input) => galleryStorage.create({ personaId, ...input }));
}

function readTimestampOverrides(value: unknown): TimestampOverrides | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const metadata =
    record.metadata && typeof record.metadata === "object" ? (record.metadata as Record<string, unknown>) : undefined;
  const timestamps =
    record.timestamps && typeof record.timestamps === "object"
      ? (record.timestamps as Record<string, unknown>)
      : metadata?.timestamps && typeof metadata.timestamps === "object"
        ? (metadata.timestamps as Record<string, unknown>)
        : undefined;

  return normalizeTimestampOverrides({
    createdAt: timestamps?.createdAt ?? metadata?.createdAt ?? record.createdAt,
    updatedAt: timestamps?.updatedAt ?? metadata?.updatedAt ?? record.updatedAt,
  });
}

const VALID_MATCHING_SOURCES = new Set<LorebookMatchingSource>([
  "character_name",
  "character_description",
  "character_personality",
  "character_scenario",
  "character_tags",
  "persona_description",
  "persona_tags",
]);

function readMatchingSources(value: unknown): LorebookMatchingSource[] {
  if (!Array.isArray(value)) return [];
  return value.filter((source): source is LorebookMatchingSource =>
    VALID_MATCHING_SOURCES.has(source as LorebookMatchingSource),
  );
}

function readFilterMode(value: unknown): LorebookFilterMode {
  const parsed = lorebookFilterModeSchema.safeParse(value);
  return parsed.success ? parsed.data : "any";
}

/**
 * Import a Marinara `.marinara.json` export envelope.
 * Dispatches to the correct handler based on the `type` field.
 */
export interface MarinaraImportOptions {
  /** The "Tag imported" / "Tag source" checkboxes; both on when left out. */
  importTags?: ImportTagOptions;
  /** The source tag; a Marinara export by default. */
  source?: string;
}

export async function importMarinara(
  envelope: ExportEnvelope,
  db: DB,
  options?: MarinaraImportOptions,
): Promise<{ success: boolean; type: ExportType; id?: string; name?: string; error?: string }> {
  const normalizedEnvelope = unwrapFolderManifestEnvelope(envelope) ?? envelope;
  if (
    !normalizedEnvelope ||
    typeof normalizedEnvelope !== "object" ||
    !normalizedEnvelope.type ||
    normalizedEnvelope.version !== 1
  ) {
    return { success: false, type: "marinara_character" as ExportType, error: "Invalid Marinara export file" };
  }

  // Only imports a person starts are tagged; the bundled presets seeded at startup are not.
  const tagging: ImportTagging | undefined = options
    ? { source: options.source ?? "marinara", options: options.importTags }
    : undefined;
  switch (normalizedEnvelope.type) {
    case "marinara_character":
      return importCharacter(normalizedEnvelope.data, db, tagging);
    case "marinara_persona":
      return importPersona(normalizedEnvelope.data, db, tagging);
    case "marinara_lorebook":
      return importLorebook(normalizedEnvelope.data, db, tagging);
    case "marinara_preset":
      return importPreset(normalizedEnvelope.data, db, tagging);
    default:
      return {
        success: false,
        type: normalizedEnvelope.type,
        error: `Unknown export type: ${normalizedEnvelope.type}`,
      };
  }
}

/** Where an import came from and which of its tags to add. */
type ImportTagging = { source: string; options?: ImportTagOptions };

function unwrapFolderManifestEnvelope(value: unknown): ExportEnvelope | null {
  if (!isJsonRecord(value)) return null;
  const looksLikeFolderManifest =
    typeof value.kind === "string" || isJsonRecord(value.manifest) || Array.isArray(value.presets);
  if (!looksLikeFolderManifest) return null;
  const entries = getFolderImportEntries(value, ["presets"]);
  for (const entry of entries) {
    const config = getFolderManifestConfig(entry);
    if (isJsonRecord(config) && typeof config.type === "string" && config.version === 1) {
      return config as unknown as ExportEnvelope;
    }
  }
  return null;
}

// Character

/** Validate and default a native character payload before it reaches storage. */
export function normalizeNativeCharacterData(data: unknown): CharacterData | null {
  const parsed = characterDataSchema.safeParse(withReadableOnboarding(withCappedRulesetSheets(data)));
  return parsed.success ? parsed.data : null;
}

/** Onboarding the boundary would refuse costs the import its onboarding, never the whole card. */
function withReadableOnboarding(data: unknown): unknown {
  if (!isJsonRecord(data) || !isJsonRecord(data.extensions)) return data;
  const { extensions, dropped, truncated } = dropUnreadableOnboarding(data.extensions);
  if (dropped) logger.warn("[import] Dropped unreadable interactive onboarding from an imported character");
  if (truncated)
    logger.warn("[import] Kept the first %d onboarding questions of an imported character", ONBOARDING_MAX_QUESTIONS);
  // Also when only ids were made unique (neither flag set).
  return extensions === data.extensions ? data : { ...data, extensions };
}

/** A ruleset sheet the boundary would refuse costs the import that sheet, never the whole card.
 *  Sheets for rulesets this install lacks are kept dormant under their key. */
function withCappedRulesetSheets(data: unknown): unknown {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  const extensions = (data as Record<string, unknown>).extensions;
  if (!extensions || typeof extensions !== "object" || Array.isArray(extensions)) return data;
  if (!("rulesetSheets" in extensions)) return data;
  const { sheets, dropped } = capImportedRulesetSheets((extensions as Record<string, unknown>).rulesetSheets);
  if (dropped.length > 0) {
    logger.warn(
      "[import] Dropped %d unusable ruleset sheet(s) from an imported character: %s",
      dropped.length,
      dropped.join(", "),
    );
  }
  const { rulesetSheets: _removed, ...rest } = extensions as Record<string, unknown>;
  return { ...(data as Record<string, unknown>), extensions: sheets ? { ...rest, rulesetSheets: sheets } : rest };
}

async function importCharacter(data: unknown, db: DB, tagging?: ImportTagging) {
  const storage = createCharactersStorage(db);
  const galleryStorage = createCharacterGalleryStorage(db);
  const d = data as {
    data?: Record<string, unknown>;
    spec?: string;
    spec_version?: string;
    metadata?: unknown;
    avatar?: unknown;
    sprites?: unknown;
    spriteCatalog?: unknown;
    gallery?: unknown;
  };
  const charData = isJsonRecord(d?.data) ? { ...d.data } : undefined;
  const metadata = d?.metadata && typeof d.metadata === "object" ? (d.metadata as Record<string, unknown>) : null;
  const comment = typeof metadata?.comment === "string" ? metadata.comment : undefined;
  if (!charData || typeof charData !== "object") {
    return { success: false, type: "marinara_character" as const, error: "Invalid character data" };
  }
  const extensions =
    charData.extensions && typeof charData.extensions === "object"
      ? ({ ...(charData.extensions as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  extensions.cardFieldAlternatives = unassignCardFieldAlternatives(extensions.cardFieldAlternatives);
  const useCharacterSheetAsReference = extensions.useCharacterSheetAsReference === true;
  delete extensions.characterSheetImageId;
  extensions.useCharacterSheetAsReference = false;
  // Shared plans and link stamps name another install's character ids.
  if (isJsonRecord(extensions.conversationSchedule)) {
    extensions.conversationSchedule = withoutScheduleRunState(extensions.conversationSchedule);
  }
  charData.extensions = extensions;
  const existingImportMetadata =
    extensions.importMetadata && typeof extensions.importMetadata === "object"
      ? ({ ...(extensions.importMetadata as Record<string, unknown>) } as Record<string, unknown>)
      : {};
  // Drop any `lorebookId` carried over from the exporter's database. It
  // refers to a row in their lorebook table, not ours, so keeping it
  // leaves an orphan that makes the character editor's "Edit Linked
  // Lorebook" button open a 404 editor stuck on a permanent shimmer
  // (`isLoading || !lorebook`). The user can click "Import Embedded
  // Lorebook" post-import to create a real linked lorebook in this DB.
  const carriedEmbeddedLorebook =
    typeof existingImportMetadata.embeddedLorebook === "object" && existingImportMetadata.embeddedLorebook
      ? (existingImportMetadata.embeddedLorebook as Record<string, unknown>)
      : null;
  if (carriedEmbeddedLorebook && "lorebookId" in carriedEmbeddedLorebook) {
    const { lorebookId: _staleLorebookId, ...sanitized } = carriedEmbeddedLorebook;
    void _staleLorebookId;
    existingImportMetadata.embeddedLorebook = sanitized;
    extensions.importMetadata = existingImportMetadata;
    charData.extensions = extensions;
  }
  const cardSpecMetadata =
    typeof d?.spec === "string" || typeof d?.spec_version === "string"
      ? {
          ...(typeof d.spec === "string" ? { spec: d.spec } : {}),
          ...(typeof d.spec_version === "string" ? { specVersion: d.spec_version } : {}),
        }
      : null;

  if (cardSpecMetadata) {
    extensions.importMetadata = {
      ...existingImportMetadata,
      card: {
        ...(existingImportMetadata.card && typeof existingImportMetadata.card === "object"
          ? (existingImportMetadata.card as Record<string, unknown>)
          : {}),
        ...cardSpecMetadata,
      },
    };
    charData.extensions = extensions;
  }

  // Wardrobe pictures arrive embedded; write them to the store before the card is parsed (#10096).
  const restoredWardrobeImages = await restoreWardrobeImages(charData);
  const normalizedCharacterData = normalizeNativeCharacterData(charData);
  if (!normalizedCharacterData) {
    await discardRestoredWardrobeImages(restoredWardrobeImages);
    return { success: false, type: "marinara_character" as const, error: "Invalid character data" };
  }
  if (tagging) {
    normalizedCharacterData.tags = withImportTags(normalizedCharacterData.tags, tagging.source, tagging.options);
  }

  let result: Awaited<ReturnType<typeof storage.create>>;
  try {
    result = await storage.create(normalizedCharacterData, undefined, readTimestampOverrides(d), comment);
  } catch (error) {
    await discardRestoredWardrobeImages(restoredWardrobeImages);
    throw error;
  }
  if (!result?.id) await discardRestoredWardrobeImages(restoredWardrobeImages);
  if (result?.id) {
    const avatar = await saveAvatarFromDataUrl(d.avatar, "character", result.id);
    if (avatar) {
      try {
        const updated = await storage.updateAvatar(result.id, avatar.avatarPath);
        if (!updated) await removeUnattachedAvatarFile({ filePath: avatar.filePath });
      } catch (error) {
        await removeUnattachedAvatarFile({ filePath: avatar.filePath });
        throw error;
      }
    }
    await restoreSprites(d.sprites, result.id, d.spriteCatalog);
    const characterSheetImageId = await restoreCharacterGallery(d.gallery, result.id, galleryStorage);
    if (characterSheetImageId) {
      await storage.update(
        result.id,
        { extensions: { characterSheetImageId, useCharacterSheetAsReference } } as Partial<CharacterData>,
        undefined,
        {
          skipVersionSnapshot: true,
          mergeExtensions: true,
        },
      );
    }
  }
  return {
    success: true,
    type: "marinara_character" as const,
    id: result?.id,
    name: normalizedCharacterData.name,
  };
}

// Persona

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string") return value;
  }
  return undefined;
}

function issueField(issue: { path: PropertyKey[] }): string | undefined {
  return typeof issue.path[0] === "string" ? issue.path[0] : undefined;
}

/**
 * Native Persona files are a compatibility boundary: preserve valid fields
 * while dropping malformed ones before the same strict create boundary used by
 * direct writes. The tolerant normalizers are deliberately limited to known
 * structured fields; direct values remain strict or are omitted here.
 */
function parseNativePersonaInput(input: Record<string, unknown>) {
  const candidate = canonicalizeLegacyPersonaInput(input) as Record<string, unknown>;
  const strict = personaCreateInputSchema.safeParse(candidate);
  if (strict.success) return strict.data;

  const invalidFields = new Set(strict.error.issues.map(issueField));
  for (const field of invalidFields) {
    switch (field) {
      case "avatarCrop":
        candidate.avatarCrop = normalizeAvatarCrop(candidate.avatarCrop);
        break;
      case "trackerCardColors":
        candidate.trackerCardColors = normalizeTrackerCardColorConfig(candidate.trackerCardColors);
        break;
      case "personaStats":
        candidate.personaStats = normalizePersonaStats(candidate.personaStats) ?? null;
        break;
      case "tags":
      case "savedStatusOptions":
      case "nameAliases":
        candidate[field] = normalizePersonaStringArray(candidate[field]);
        break;
      case "convoBehavior":
        candidate.convoBehavior = normalizeConvoBehavior(candidate.convoBehavior) ?? null;
        break;
    }
  }

  const salvaged = personaCreateInputSchema.safeParse(candidate);
  if (salvaged.success) return salvaged.data;

  // Normalizers intentionally leave extension keys alone, so a normalized
  // structured value can still violate a strict known-field rule (for example
  // unsafe tracker paint). Drop each remaining invalid top-level field; an
  // empty native name receives the import default instead.
  for (const issue of salvaged.error.issues) {
    const field = issueField(issue);
    if (field === "name") candidate.name = "Imported persona";
    else if (field) delete candidate[field];
  }
  return personaCreateInputSchema.parse(candidate);
}

/** A persona file's `wardrobe`: an object, or the JSON string older exports wrote. Anything else is no wardrobe. */
function decodeExportedWardrobe(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return undefined;
    }
  }
  return isJsonRecord(value) ? (value as Record<string, unknown>) : undefined;
}

async function importPersona(data: unknown, db: DB, tagging?: ImportTagging) {
  const storage = createCharactersStorage(db);
  const galleryStorage = createPersonaGalleryStorage(db);
  if (!isJsonRecord(data)) {
    return { success: false, type: "marinara_persona" as const, error: "Invalid persona data" };
  }
  const d = data as Record<string, unknown>;
  const timestampOverrides = readTimestampOverrides(d);
  // Alias selection and native-import defaults stay local; the shared adapter
  // owns the legacy structured-field inventory and its decoding policy.
  const personaInput: Record<string, unknown> = {
    cardFieldAlternatives: unassignCardFieldAlternatives(d.cardFieldAlternatives),
    name: typeof d.name === "string" ? d.name : "Imported persona",
    ...(d.avatarCrop === undefined ? {} : { avatarCrop: d.avatarCrop }),
    ...(d.trackerCardColors === undefined ? {} : { trackerCardColors: d.trackerCardColors }),
    ...(d.personaStats === undefined ? {} : { personaStats: d.personaStats }),
    ...(d.trackerCustomFieldDefaults === undefined ? {} : { trackerCustomFieldDefaults: d.trackerCustomFieldDefaults }),
    ...(tagging
      ? { tags: withImportTags(Array.isArray(d.tags) ? d.tags : parseTagList(d.tags), tagging.source, tagging.options) }
      : d.tags === undefined
        ? {}
        : { tags: d.tags }),
    ...(d.savedStatusOptions === undefined ? {} : { savedStatusOptions: d.savedStatusOptions }),
    ...(d.nameAliases === undefined ? {} : { nameAliases: d.nameAliases }),
    ...(d.convoBehavior === undefined ? {} : { convoBehavior: d.convoBehavior }),
    ...(typeof d.versioningEnabled === "boolean" ? { versioningEnabled: d.versioningEnabled } : {}),
    // #7053: the export writes the public boolean contract for the image-appearance
    // toggle. Without these the exported override was silently dropped on import,
    // so a persona round-trip lost the switch and the text.
    ...(typeof d.imageAppearanceEnabled === "boolean" ? { imageAppearanceEnabled: d.imageAppearanceEnabled } : {}),
    ...(typeof d.imageAppearance === "string" ? { imageAppearance: d.imageAppearance } : {}),
    ...(typeof d.imageNegativeTags === "string" ? { imageNegativeTags: d.imageNegativeTags } : {}),
  };
  for (const field of [
    "comment",
    "creator",
    "phoneticName",
    "summary",
    "mes_example",
    "description",
    "personality",
    "scenario",
    "backstory",
    "appearance",
    "publicFace",
    "nameColor",
    "dialogueColor",
    "boxColor",
    "convoDisplayName",
    "aboutMe",
  ] as const) {
    const value = d[field];
    if (typeof value === "string") personaInput[field] = value;
  }
  const personaVersion = firstString(d.personaVersion, d.persona_version, d.character_version);
  if (personaVersion !== undefined) personaInput.personaVersion = personaVersion;
  const creatorNotes = firstString(d.creatorNotes, d.creator_notes);
  if (creatorNotes !== undefined) personaInput.creatorNotes = creatorNotes;

  // The wardrobe and its embedded pictures (#10239), like a character's (#10096): pictures go to the store before the
  // persona is parsed, because the schema keeps only local paths. Older exports carry the wardrobe as a JSON string.
  const wardrobeHolder = { extensions: { wardrobe: decodeExportedWardrobe(d.wardrobe) } };
  const restoredWardrobeImages = await restoreWardrobeImages(wardrobeHolder);
  if (wardrobeHolder.extensions.wardrobe !== undefined) personaInput.wardrobe = wardrobeHolder.extensions.wardrobe;

  let parsed: ReturnType<typeof parseNativePersonaInput>;
  let result: Awaited<ReturnType<typeof storage.createPersona>>;
  const useCharacterSheetAsReference =
    d.useCharacterSheetAsReference === true || d.useCharacterSheetAsReference === "true";
  try {
    parsed = parseNativePersonaInput(personaInput);
    const { name, description, extra } = encodePersonaCreate(parsed);
    result = await storage.createPersona(
      personaWriteFromEncoded({
        ...extra,
        name,
        description,
        characterSheetImageId: null,
        useCharacterSheetAsReference: "false",
      }),
      { timestampOverrides },
    );
  } catch (error) {
    await discardRestoredWardrobeImages(restoredWardrobeImages);
    throw error;
  }
  if (!result?.id) await discardRestoredWardrobeImages(restoredWardrobeImages);
  if (result?.id) {
    let avatar: SavedAvatar | null = null;
    try {
      avatar = await saveAvatarFromDataUrl(d.avatar, "persona", result.id);
      if (avatar) {
        const updated = await storage.updatePersona(result.id, { avatarPath: avatar.avatarPath });
        if (!updated) throw new Error("Imported persona disappeared before its avatar could be attached");
      }
    } catch (err) {
      if (avatar) await removeUnattachedAvatarFile({ filePath: avatar.filePath });
      logger.warn(err, "Skipped optional persona avatar restore for %s; persona row is already imported", result.id);
    }
    try {
      await restoreSprites(d.sprites, result.id, d.spriteCatalog);
    } catch (err) {
      logger.warn(err, "Skipped optional persona sprite restore for %s; persona row is already imported", result.id);
    }
    try {
      const characterSheetImageId = await restorePersonaGallery(d.gallery, result.id, galleryStorage);
      if (characterSheetImageId) {
        await storage.updatePersona(
          result.id,
          personaWriteFromEncoded({
            characterSheetImageId,
            useCharacterSheetAsReference: String(useCharacterSheetAsReference),
          }),
          { skipVersionSnapshot: true },
        );
      }
    } catch (err) {
      logger.warn(err, "Skipped optional persona gallery restore for %s; persona row is already imported", result.id);
    }
  }
  return { success: true, type: "marinara_persona" as const, id: result?.id, name: parsed.name };
}

// Lorebook

async function importLorebook(data: unknown, db: DB, tagging?: ImportTagging) {
  return importLorebookPayload(data, db, tagging);
}

async function importLorebookPayload(data: unknown, db: DB, tagging?: ImportTagging) {
  const storage = createLorebooksStorage(db);
  const d = data as {
    lorebook?: Record<string, unknown>;
    entries?: Record<string, unknown>[];
    folders?: Record<string, unknown>[];
  };
  if (!d?.lorebook) {
    return { success: false, type: "marinara_lorebook" as const, error: "Invalid lorebook data" };
  }
  const decodedImages = new Map<Record<string, unknown>, Awaited<ReturnType<typeof decodeLorebookImages>>>();
  for (const entry of d.entries ?? []) decodedImages.set(entry, await decodeLorebookImages(entry.images));
  const savedImages = new Map<Record<string, unknown>, Awaited<ReturnType<typeof saveDecodedLorebookImages>>>();
  const lb = d.lorebook;
  // Links and chat scope name rows of the exporting install. Keep the ones that exist here (a restore on
  // the same install), so links do not dangle and a "specific chats" scope does not hide the book everywhere.
  const scope = readLorebookScope(lb.scope);
  const legacyChatId = typeof lb.chatId === "string" ? lb.chatId : null;
  const [characterIds, personaIds, localChatIds] = await Promise.all([
    // Personas are cards in `characters` since storage format 12 (#10015): each link keeps its own library.
    keepLocalCardIds(db, "character", readLinkIds(lb.characterIds, lb.characterId)),
    keepLocalCardIds(db, "persona", readLinkIds(lb.personaIds, lb.personaId)),
    keepLocalIds(db, chats, legacyChatId ? [...scope.chatIds, legacyChatId] : scope.chatIds),
  ]);
  const scopeChatIds = scope.chatIds.filter((chatId) => localChatIds.includes(chatId));
  // A "specific chats" scope with none of its chats here applies to all chats, so the book can be added to
  // one. It is then imported as non-global, or a global book limited to a few chats would join every chat.
  const scopeCollapsed = scope.mode === "specific" && scopeChatIds.length === 0;
  let newLb: Record<string, unknown> | null = null;
  try {
    for (const entry of d.entries ?? [])
      savedImages.set(entry, await saveDecodedLorebookImages(decodedImages.get(entry)!));
    newLb = (await storage.create(
      {
        name: String(lb.name ?? "Imported lorebook"),
        description: String(lb.description ?? ""),
        category: (lb.category as any) ?? "uncategorized",
        scanDepth: Number(lb.scanDepth ?? 2),
        tokenBudget: Number(lb.tokenBudget ?? 2048),
        entryLimit: Number(lb.entryLimit ?? 100),
        recursiveScanning: Boolean(lb.recursiveScanning),
        maxRecursionDepth: Number(lb.maxRecursionDepth ?? 3),
        // A file without the flag gets the new-lorebook default (Settings > Advanced > Features).
        excludeFromVectorization:
          lb.excludeFromVectorization == null ? undefined : Boolean(lb.excludeFromVectorization),
        vectorQueryDepth: Number(lb.vectorQueryDepth ?? 10),
        vectorIncludeAssistant: lb.vectorIncludeAssistant === true,
        vectorScoreThreshold: Number(lb.vectorScoreThreshold ?? 0.3),
        vectorMaxResults: Number(lb.vectorMaxResults ?? 10),
        newEntryPlacement: parseLorebookNewEntryPlacement(lb.newEntryPlacement),
        characterIds,
        personaIds,
        chatId: legacyChatId && localChatIds.includes(legacyChatId) ? legacyChatId : null,
        isGlobal: !scopeCollapsed && (lb.isGlobal === true || lb.isGlobal === "true"),
        enabled: lb.enabled !== false,
        scope: scopeCollapsed ? { mode: "all", chatIds: [] } : { ...scope, chatIds: scopeChatIds },
        tags: tagging
          ? withImportTags(parseTagList(lb.tags), tagging.source, tagging.options)
          : Array.isArray(lb.tags)
            ? lb.tags.map(String)
            : [],
        generatedBy: "import",
        sourceAgentId: typeof lb.sourceAgentId === "string" ? lb.sourceAgentId : null,
      },
      readTimestampOverrides(lb),
    )) as Record<string, unknown> | null;

    // Re-create folders in two passes so nesting survives the round-trip. A child
    // folder can be listed before its parent, so pass 1 creates every folder at
    // root and builds the old-ID → new-ID remap; pass 2 re-parents each folder
    // through that remap. Every move is validated with canReparentFolder (the same
    // guard the PATCH route uses), so a malformed/hand-edited export can never
    // persist a cycle — an unresolvable or cyclic parent just leaves that folder at
    // root. Older exports without `folders` skip both passes and entries land at root.
    const folderIdRemap = new Map<string, string>();
    if (newLb && Array.isArray(d.folders) && d.folders.length > 0) {
      const lorebookId = newLb.id as string;
      // Pass 1 — create at root, remembering each folder's exported parent (old ID).
      const pendingReparents: Array<{ newId: string; oldParentId: string }> = [];
      for (const f of d.folders) {
        const oldId = typeof f.id === "string" ? f.id : null;
        const created = (await storage.createFolder(lorebookId, {
          name: String(f.name ?? "Folder"),
          enabled: f.enabled !== false,
          parentFolderId: null,
          order: Number(f.order ?? 0),
        })) as Record<string, unknown> | null;
        const newId = created?.id;
        if (oldId && typeof newId === "string") {
          folderIdRemap.set(oldId, newId);
          const oldParentId = typeof f.parentFolderId === "string" ? f.parentFolderId : null;
          if (oldParentId) pendingReparents.push({ newId, oldParentId });
        }
      }
      // Pass 2 — re-parent through the remap. `folderRows` mirrors the DB state so
      // canReparentFolder sees each applied move; an invalid move (dangling or
      // cyclic parent) is skipped, leaving that folder at root like the editor does.
      const folderRows = Array.from(folderIdRemap.values()).map((id) => ({
        id,
        lorebookId,
        parentFolderId: null as string | null,
      }));
      const rowById = new Map(folderRows.map((row) => [row.id, row]));
      for (const { newId, oldParentId } of pendingReparents) {
        const newParentId = folderIdRemap.get(oldParentId);
        if (!newParentId) continue; // parent wasn't part of the export → leave at root
        if (!canReparentFolder(folderRows, newId, newParentId).ok) continue;
        await storage.updateFolder(newId, { parentFolderId: newParentId }, lorebookId);
        const row = rowById.get(newId);
        if (row) row.parentFolderId = newParentId;
      }
    }

    if (newLb && Array.isArray(d.entries) && d.entries.length > 0) {
      const entries = [];
      for (const e of d.entries) {
        const oldFolderId = typeof e.folderId === "string" ? e.folderId : null;
        const newFolderId = oldFolderId ? (folderIdRemap.get(oldFolderId) ?? null) : null;
        entries.push({
          name: String(e.name ?? ""),
          content: String(e.content ?? ""),
          images: savedImages.get(e) ?? [],
          // Description, ephemeral, locked, and recursion flags
          // were absent from the previous map, so an exported lorebook would lose
          // these fields on re-import. Knowledge-router matching uses description,
          // ephemeral controls auto-disable countdown, locked protects entries
          // from the Lorebook Keeper agent, and recursion flags gate recursive
          // scanning — all behaviors that should round-trip.
          description: String(e.description ?? ""),
          keys: Array.isArray(e.keys) ? e.keys.map(String) : [],
          secondaryKeys: Array.isArray(e.secondaryKeys) ? e.secondaryKeys.map(String) : [],
          enabled: e.enabled !== false,
          constant: Boolean(e.constant),
          selective: Boolean(e.selective),
          selectiveLogic: resolveNativeSelectiveLogic(e.selectiveLogic),
          probability: e.probability != null ? Number(e.probability) : null,
          scanDepth: e.scanDepth != null ? Number(e.scanDepth) : null,
          matchWholeWords: Boolean(e.matchWholeWords),
          caseSensitive: Boolean(e.caseSensitive),
          useRegex: Boolean(e.useRegex),
          characterFilterMode: readFilterMode(e.characterFilterMode),
          characterFilterIds: Array.isArray(e.characterFilterIds) ? e.characterFilterIds.map(String) : [],
          characterTagFilterMode: readFilterMode(e.characterTagFilterMode),
          characterTagFilters: Array.isArray(e.characterTagFilters) ? e.characterTagFilters.map(String) : [],
          generationTriggerFilterMode: readFilterMode(e.generationTriggerFilterMode),
          generationTriggerFilters: Array.isArray(e.generationTriggerFilters)
            ? e.generationTriggerFilters.map(String)
            : [],
          additionalMatchingSources: readMatchingSources(e.additionalMatchingSources),
          position: resolveNativePosition(e.position),
          outletName: String(e.outletName ?? ""),
          depth: Number(e.depth ?? 4),
          order: Number(e.order ?? 100),
          role: resolveLorebookEntryRole(e.role),
          sticky: e.sticky != null ? Number(e.sticky) : null,
          cooldown: e.cooldown != null ? Number(e.cooldown) : null,
          delay: e.delay != null ? Number(e.delay) : null,
          ephemeral: e.ephemeral != null ? Number(e.ephemeral) : null,
          group: String(e.group ?? ""),
          groupWeight: e.groupWeight != null ? Number(e.groupWeight) : null,
          folderId: newFolderId,
          locked: Boolean(e.locked),
          preventRecursion: e.preventRecursion == null ? true : Boolean(e.preventRecursion),
          excludeRecursion: Boolean(e.excludeRecursion),
          delayUntilRecursion: Boolean(e.delayUntilRecursion),
          excludeFromVectorization: Boolean(e.excludeFromVectorization),
          tag: String(e.tag ?? ""),
          relationships: (e.relationships as any) ?? {},
          dynamicState: (e.dynamicState as any) ?? {},
          activationConditions: (e.activationConditions as any) ?? [],
          schedule: (e.schedule as any) ?? null,
          ...parseLorebookDecisionActivation(e),
        });
      }
      await storage.bulkCreateEntries(newLb.id as string, entries);
    }

    return {
      success: true,
      type: "marinara_lorebook" as const,
      id: newLb?.id as string,
      name: String(lb.name ?? "Imported lorebook"),
    };
  } catch (error) {
    if (newLb) await storage.remove(newLb.id as string);
    await discardImportedLorebookImages(savedImages.values(), decodedImages.values());
    throw error;
  }
}

// Preset

async function importPreset(data: unknown, db: DB, tagging?: ImportTagging) {
  const storage = createPromptsStorage(db);
  const d = data as {
    preset?: Record<string, unknown>;
    sections?: Record<string, unknown>[];
    groups?: Record<string, unknown>[];
    choiceBlocks?: Record<string, unknown>[];
    regexScripts?: Record<string, unknown>[];
  };
  if (!d?.preset) {
    return { success: false, type: "marinara_preset" as const, error: "Invalid preset data" };
  }
  const p = d.preset;

  const newPreset = await storage.create(
    {
      name: String(p.name ?? "Imported preset"),
      description: String(p.description ?? ""),
      conversationPrompt: String(p.conversationPrompt ?? p.conversation_prompt ?? ""),
      gamePrompt: String(p.gamePrompt ?? p.game_prompt ?? ""),
      gameStorySettings: parseGamePresetStorySettings(p.gameStorySettings ?? p.game_story_settings),
      variableGroups: safeParseJson(p.variableGroups, []),
      variableValues: safeParseJson(p.variableValues, {}),
      // Checked against the parameter schema; storage drops token limits.
      parameters: parseStoredGenerationParameters(p.parameters) ?? {},
      wrapFormat: (p.wrapFormat as any) ?? "xml",
      scopedRegexMode: resolveScopedRegexMode(p.scopedRegexMode),
      author: String(p.author ?? ""),
      tags: tagging ? withImportTags(parseTagList(p.tags), tagging.source, tagging.options) : parseTagList(p.tags),
    },
    readTimestampOverrides(p),
  );
  if (!newPreset) {
    return { success: false, type: "marinara_preset" as const, error: "Failed to create preset" };
  }

  // Re-create groups with old→new ID mapping
  const groupMap = new Map<string, string>();
  if (Array.isArray(d.groups)) {
    for (const g of d.groups) {
      const newGroup = await storage.createGroup({
        presetId: newPreset.id,
        name: String(g.name ?? ""),
        parentGroupId: null, // fixed below
        order: Number(g.order ?? 100),
        enabled: g.enabled === true || g.enabled === "true",
      });
      if (newGroup) groupMap.set(String(g.id), newGroup.id);
    }
    // Fix parent references
    for (const g of d.groups) {
      if (g.parentGroupId && groupMap.has(String(g.parentGroupId))) {
        const newGId = groupMap.get(String(g.id));
        if (newGId) {
          await storage.updateGroup(newGId, {
            parentGroupId: groupMap.get(String(g.parentGroupId))!,
          });
        }
      }
    }
  }

  // Re-create sections with old→new ID mapping
  const sectionMap = new Map<string, string>();
  if (Array.isArray(d.sections)) {
    for (const s of d.sections) {
      const groupId = s.groupId ? (groupMap.get(String(s.groupId)) ?? null) : null;
      const newSection = await storage.createSection({
        presetId: newPreset.id,
        identifier: String(s.identifier ?? ""),
        name: String(s.name ?? ""),
        content: String(s.content ?? ""),
        role: (s.role as any) ?? "system",
        enabled: s.enabled === true || s.enabled === "true",
        isMarker: s.isMarker === true || s.isMarker === "true",
        groupId,
        markerConfig: s.markerConfig ? safeParseJson(s.markerConfig, null) : null,
        injectionPosition: (s.injectionPosition as any) ?? "ordered",
        injectionDepth: Number(s.injectionDepth ?? 0),
        injectionOrder: Number(s.injectionOrder ?? 100),
        forbidOverrides: s.forbidOverrides === true || s.forbidOverrides === "true",
        skipWrap: s.skipWrap === true || s.skipWrap === "true",
      });
      if (newSection) sectionMap.set(String(s.id), newSection.id);
    }
  }

  // Re-create choice blocks
  if (Array.isArray(d.choiceBlocks)) {
    for (const v of d.choiceBlocks) {
      await storage.createChoiceBlock({
        presetId: newPreset.id,
        variableName: String(v.variableName ?? ""),
        question: String(v.question ?? ""),
        options: safeParseJson(v.options, []),
        multiSelect: v.multiSelect === true || v.multiSelect === "true",
        separator: String(v.separator ?? ", "),
        randomPick: v.randomPick === true || v.randomPick === "true",
        displayMode: v.displayMode === "buttons" || v.displayMode === "listbox" ? v.displayMode : "auto",
        optionSort: v.optionSort === "alphabetical" ? "alphabetical" : "manual",
      });
    }
  }

  // Remap section/group order arrays
  const oldSectionOrder = safeParseJson(p.sectionOrder, []) as string[];
  const newSectionOrder = oldSectionOrder.map((sid) => sectionMap.get(sid)).filter(Boolean) as string[];
  const oldGroupOrder = safeParseJson(p.groupOrder, []) as string[];
  const newGroupOrder = oldGroupOrder.map((gid) => groupMap.get(gid)).filter(Boolean) as string[];
  const defaultChoices = safeParseJson<unknown>(p.defaultChoices, {});
  await storage.update(newPreset.id, {
    sectionOrder: newSectionOrder,
    groupOrder: newGroupOrder,
    defaultChoices: normalizeDefaultChoices(defaultChoices),
  });

  // The preset's own regex scripts come back linked to the new preset, after every existing script.
  if (Array.isArray(d.regexScripts) && d.regexScripts.length > 0) {
    const regexStorage = createRegexScriptsStorage(db);
    const existing = await regexStorage.list();
    const orderBase = existing.reduce((maximum, script) => Math.max(maximum, script.order), -1) + 1;
    const entries = d.regexScripts
      .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === "object")
      .map((entry, index) => ({ entry, rank: typeof entry.order === "number" ? entry.order : index }))
      .sort((a, b) => a.rank - b.rank);
    for (const [index, { entry }] of entries.entries()) {
      const parsed = importRegexScriptSchema.safeParse({
        ...entry,
        targetCharacterIds: [],
        targetPromptPresetIds: [newPreset.id],
        order: orderBase + index,
      });
      if (!parsed.success) {
        logger.warn("Skipped an invalid regex script in preset %s", newPreset.id);
        continue;
      }
      await regexStorage.create(parsed.data);
    }
  }

  return {
    success: true,
    type: "marinara_preset" as const,
    id: newPreset.id,
    name: String(p.name ?? "Imported preset"),
  };
}

/** Safely parse a value that may be a JSON string or already an object. */
function safeParseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}
