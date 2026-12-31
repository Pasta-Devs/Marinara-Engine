// Card exports (#10015, one door: a card exports in its own library's format): the native file with its avatar,
// sprites and gallery streamed in, the Compatible V2 card, the PNG card, and the files of a bulk ZIP (#10605). The
// route sets the download headers and sends what these build.
import { z } from "zod";
import {
  encodePersonaCreate,
  projectPersona,
  parseChatImageGenerationRecord,
  personaCreateInputSchema,
  personaLocalPaintSchema,
  restoreBakedGreetingImages,
  unassignCardFieldAlternatives,
  withoutScheduleRunState,
} from "@marinara-engine/shared";
import type { ExportEnvelope } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createCharactersStorage, flatPersonaRow, type PersonaCardRow } from "../storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { LOREBOOK_EXPORT_IMAGE_MAX_BYTES } from "../lorebook/lorebook-images.js";
import { embedCardReferenceImages, embedExportedWardrobeImages } from "../lorebook/wardrobe-images.js";
import { readOptionalSpriteCatalog } from "../sprites/sprite-catalog.js";
import { resolveStoredGalleryFile } from "../image/gallery-file-lifecycle.js";
import { loadEntityImageGenerationSources, resolveEntityImageGeneration } from "../image/entity-image-variants.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { createJsonSlot, singleChunk, streamJsonWithSlot, type JsonSlotPart } from "../../utils/export-stream.js";
import { toSafeExportName } from "../../utils/security.js";
import { injectTextChunk } from "../../utils/png-chunks.js";
import {
  readAvatarAsPng,
  readAvatarDataUrl,
  readImageAsDataUrl,
  readSpritesForId,
  spriteExportEntries,
} from "../../platform/card-media-files.js";
import { MARINARA_EXPORT_MARKER } from "../import/st-character.importer.js";
import { logger } from "../../lib/logger.js";
import { normalizeAvatarCrop, withoutBlankGreetings, withoutImportTags } from "@marinara-engine/shared";

export type ExportFormat = "native" | "compatible";

// Read each gallery image for an owner (metadata row + binary on disk) as it is
// written, so a large gallery is never held in memory at once (#7115).
async function* galleryExportEntries(
  db: DB,
  images: any[],
  characterSheetImageId: string | null,
): AsyncGenerator<Record<string, unknown>> {
  const sources = await loadEntityImageGenerationSources(db, images);
  for (const img of images) {
    const generation = parseChatImageGenerationRecord(await resolveEntityImageGeneration(db, img, sources));
    // img.filePath is stored relative to data/gallery/ — usually
    // "characters/<id>/<filename>", but GENERATED images keep their canonical
    // chat-scoped or "shared/<filename>" path. Resolve through the same helper
    // the serving route uses so those rows export their bytes too instead of
    // being silently dropped (which stranded card://self refs to them).
    const relPath: string = typeof img.filePath === "string" ? img.filePath : "";
    const storedFile = relPath ? resolveStoredGalleryFile(relPath) : null;
    if (!storedFile) continue;
    const dataUrl = await readImageAsDataUrl(storedFile.directory, storedFile.filename);
    if (!dataUrl) continue;
    yield {
      filename: storedFile.filename,
      data: dataUrl,
      prompt: img.prompt ?? "",
      ...(generation ? { generation } : {}),
      ...(img.variantGroupId
        ? { variantGroupId: img.variantGroupId, variantSelected: img.variantSelected ?? 0, createdAt: img.createdAt }
        : {}),
      provider: img.provider ?? "",
      model: img.model ?? "",
      width: img.width ?? null,
      height: img.height ?? null,
      // Gallery labels (custom emoji, sticker, background + place names) travel with the picture.
      ...(img.customKind ? { customKind: img.customKind, customName: img.customName ?? null } : {}),
      ...(img.description ? { description: img.description } : {}),
      ...(img.id === characterSheetImageId ? { isCharacterSheet: true } : {}),
    };
  }
}

/** A native export whose avatar, sprites and gallery are streamed in at the slot. */
type NativeExport = { envelope: ExportEnvelope; slot: string; parts: JsonSlotPart[] };

function nativeExportImageParts(
  db: DB,
  avatarPath: string | null | undefined,
  ownerId: string,
  gallery: any[],
  characterSheetImageId: string | null,
): JsonSlotPart[] {
  return [
    { key: "avatar", value: () => readAvatarDataUrl(avatarPath) },
    { key: "sprites", items: spriteExportEntries(ownerId) },
    { key: "gallery", items: galleryExportEntries(db, gallery, characterSheetImageId) },
  ];
}

/** Stream a native export as JSON text: compact for single downloads, indented inside bulk ZIPs as before. */
export function streamNativeExport({ envelope, slot, parts }: NativeExport, space = 0) {
  return streamJsonWithSlot(envelope, slot, parts, space);
}

function cardFieldAlternativesForExport(value: unknown) {
  try {
    return unassignCardFieldAlternatives(value);
  } catch (error) {
    // Malformed stored shapes fail closed; foreign assignment conflicts are already cleared above.
    if (error instanceof z.ZodError) return [];
    throw error;
  }
}

/** Shared plans and link stamps name this install's character ids, so a card leaves without them. */
function stripScheduleRunState(extensions: Record<string, unknown>) {
  const schedule = extensions.conversationSchedule;
  if (schedule && typeof schedule === "object" && !Array.isArray(schedule)) {
    extensions.conversationSchedule = withoutScheduleRunState(schedule);
  }
}

async function buildNativeCharacterExport(
  db: DB,
  char: { id: string; createdAt: string; updatedAt: string; comment?: string | null; avatarPath?: string | null },
  data: any,
  galleryStorage: { listByCharacterId: (id: string) => Promise<any[]> },
): Promise<NativeExport> {
  const extensions = parseJsonRecord(data?.extensions);
  const characterSheetImageId =
    typeof extensions.characterSheetImageId === "string" ? extensions.characterSheetImageId : null;
  const portableExtensions: Record<string, unknown> = {
    ...extensions,
    cardFieldAlternatives: cardFieldAlternativesForExport(extensions.cardFieldAlternatives),
  };
  delete portableExtensions.characterSheetImageId;
  stripScheduleRunState(portableExtensions);
  const portableData = { ...data, extensions: portableExtensions };
  const gallery = await galleryStorage.listByCharacterId(char.id);
  const slot = createJsonSlot();
  return {
    envelope: {
      type: "marinara_character",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        spec: "chara_card_v2",
        spec_version: "2.0",
        data: portableData,
        spriteCatalog: await readOptionalSpriteCatalog(char.id),
        // avatar, sprites and gallery are streamed here, in that order.
        [slot]: 0,
        metadata: {
          createdAt: char.createdAt,
          updatedAt: char.updatedAt,
          comment: char.comment ?? "",
        },
      },
    },
    slot,
    parts: nativeExportImageParts(db, char.avatarPath, char.id, gallery, characterSheetImageId),
  };
}

/**
 * A Compatible card carries the Title / comment under Marinara's own extension key, which other apps ignore (#11584).
 * It is kept beside the card, so `comment` from the row is the only value sent: one left in the extensions is dropped.
 */
export function putCompatibleCardComment(extensions: Record<string, unknown>, comment: string | null | undefined) {
  const { comment: _stored, ...marinara } = parseJsonRecord(extensions.marinara);
  if (comment) marinara.comment = comment;
  if (Object.keys(marinara).length > 0) extensions.marinara = marinara;
  else delete extensions.marinara;
}

/**
 * `comment` is the Title / comment of the card's row.
 *
 * `keepOnboarding` is for the Compatible PNG route only. The PNG is the file
 * authors hand around, so a Marinara user importing it should still get the
 * card's onboarding; other front-ends ignore the unknown extension key. The
 * Compatible JSON export deliberately omits it, so that stays a clean V2 card.
 */
/** Crops a PNG to a saved source-rectangle avatar crop (normalized 0–1 coordinates); anything else is unchanged. */
export async function applyAvatarCropForExport(png: Buffer, rawCrop: unknown): Promise<Buffer> {
  const crop = normalizeAvatarCrop(rawCrop);
  if (!crop || !("srcWidth" in crop)) return png;
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(png).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (!width || !height) return png;
    const left = Math.max(0, Math.min(width - 1, Math.round(crop.srcX * width)));
    const top = Math.max(0, Math.min(height - 1, Math.round(crop.srcY * height)));
    const cropWidth = Math.max(1, Math.min(width - left, Math.round(crop.srcWidth * width)));
    const cropHeight = Math.max(1, Math.min(height - top, Math.round(crop.srcHeight * height)));
    if (left === 0 && top === 0 && cropWidth === width && cropHeight === height) return png;
    return await sharp(png).extract({ left, top, width: cropWidth, height: cropHeight }).png().toBuffer();
  } catch (err) {
    logger.warn(err, "Could not apply the avatar crop to a card export; exporting the whole picture");
    return png;
  }
}

export function buildCompatibleCharacterExport(
  data: any,
  sprites: Array<{ filename: string; data: string }> = [],
  {
    comment,
    keepOnboarding = false,
    spriteCatalog,
  }: { comment?: string | null; keepOnboarding?: boolean; spriteCatalog?: unknown } = {},
) {
  // Compatible cards carry no gallery, so baked greeting images go back to their web links. A blank greeting would
  // be a blank swipe in other apps (QC panel 3, p3-13).
  data = data ? withoutBlankGreetings(restoreBakedGreetingImages(data)) : data;
  const extensions = { ...parseJsonRecord(data?.extensions) };
  extensions.cardFieldAlternatives = cardFieldAlternativesForExport(extensions.cardFieldAlternatives);
  delete extensions.bakedGreetingImages;
  const description = [typeof data?.description === "string" ? data.description : ""];
  for (const [key, label] of [
    ["backstory", "Backstory"],
    ["appearance", "Appearance"],
  ] as const) {
    const value = extensions[key];
    if (typeof value !== "string" || !value.trim()) continue;
    description.push(`${label}:\n${value}`);
    // V2 readers use description; omit the moved extension to avoid duplicate
    // prompt fields when this compatible card is imported back into Marinara.
    delete extensions[key];
  }
  delete extensions.characterSheetImageId;
  stripScheduleRunState(extensions);
  if (!keepOnboarding) delete extensions.onboarding;
  extensions.useCharacterSheetAsReference = false;
  putCompatibleCardComment(extensions, comment);
  // This library's own bookkeeping stays home (Nov 30 panel p3-03): how and from where the card was imported
  // (with a local lorebook id), the tags the import added ("Imported", "ST") and the version-history switch.
  // Native exports keep them.
  const exportTags =
    extensions.importMetadata && Array.isArray(data?.tags)
      ? withoutImportTags(
          data.tags,
          typeof extensions.botBrowserSource === "string" ? extensions.botBrowserSource : null,
        )
      : undefined;
  delete extensions.importMetadata;
  delete extensions.versioningEnabled;
  // Marinara's short summary is not a Chara Card V2 field: it travels under extensions.marinara, and an import
  // puts it back. The export marker tells Marinara a card file is its own export (no "Imported" / "ST" tags).
  const { summary, ...specData } = (data ?? {}) as Record<string, unknown>;
  // The import names an embedded book "<Character> — <Book>" in the Library; the card gets the book's own name back.
  const book = specData.character_book;
  if (book && typeof book === "object" && typeof (book as { name?: unknown }).name === "string") {
    const prefix = typeof specData.name === "string" ? `${specData.name} — ` : "";
    const bookName = (book as { name: string }).name;
    if (prefix.length > 3 && bookName.startsWith(prefix) && bookName.length > prefix.length) {
      specData.character_book = { ...(book as Record<string, unknown>), name: bookName.slice(prefix.length) };
    }
  }
  // Sprites travel only when this export adds them: a copy left in the stored card (an older import) stays home.
  const {
    sprites: _storedSprites,
    spriteCatalog: _storedCatalog,
    ...storedMarinara
  } = parseJsonRecord(extensions.marinara);
  extensions.marinara = {
    ...storedMarinara,
    exportedBy: MARINARA_EXPORT_MARKER,
    ...(typeof summary === "string" && summary.trim() ? { summary } : {}),
    ...(sprites.length > 0 || spriteCatalog !== undefined
      ? { sprites, ...(spriteCatalog !== undefined ? { spriteCatalog } : {}) }
      : {}),
  };
  return {
    spec: "chara_card_v2",
    spec_version: "2.0",
    data: {
      ...specData,
      ...(exportTags ? { tags: exportTags } : {}),
      description: description.filter(Boolean).join("\n\n"),
      extensions,
    },
  };
}

async function buildNativePersonaExport(
  db: DB,
  persona: Record<string, unknown>,
  galleryStorage: { listByPersonaId: (id: string) => Promise<any[]> },
): Promise<NativeExport> {
  const {
    id: _id,
    createdAt,
    updatedAt,
    avatarPath,
    isActive: _isActive,
    characterSheetImageId: rawCharacterSheetImageId,
    ...personaData
  } = persona;
  const personaId = typeof _id === "string" ? _id : "";
  const characterSheetImageId = typeof rawCharacterSheetImageId === "string" ? rawCharacterSheetImageId : null;
  const gallery = personaId ? await galleryStorage.listByPersonaId(personaId) : [];
  const slot = createJsonSlot();
  return {
    envelope: {
      type: "marinara_persona",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        ...personaData,
        spriteCatalog: personaId ? await readOptionalSpriteCatalog(personaId) : undefined,
        // avatar, sprites and gallery are streamed here, in that order.
        [slot]: 0,
        metadata: {
          createdAt,
          updatedAt,
        },
      },
    },
    slot,
    parts: nativeExportImageParts(
      db,
      typeof avatarPath === "string" ? avatarPath : null,
      personaId,
      gallery,
      characterSheetImageId,
    ),
  };
}

function buildCompatiblePersonaExport(persona: Record<string, unknown>) {
  const {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    avatarPath: _avatarPath,
    isActive: _isActive,
    characterSheetImageId: _characterSheetImageId,
    useCharacterSheetAsReference: _useCharacterSheetAsReference,
    ...personaData
  } = persona;
  return {
    ...personaData,
    extensions: {
      marinara: {
        exportedAt: new Date().toISOString(),
        source: "Marinara Engine compatibility export",
      },
    },
  };
}

function canonicalizePersonaForExport(stored: PersonaCardRow): {
  row: Record<string, unknown>;
  usesFallbackName: boolean;
} {
  // Exports keep the flat persona file shape; build it from the card.
  const flat = flatPersonaRow(stored);
  const persona = flat as unknown as Record<string, unknown>;
  const projected = projectPersona(flat);
  const {
    id: _id,
    avatarPath: _avatarPath,
    isActive: _isActive,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...projectedFields
  } = projected;
  const validationFields: Record<string, unknown> = {
    ...projectedFields,
    cardFieldAlternatives: unassignCardFieldAlternatives(projectedFields.cardFieldAlternatives),
  };
  const usesFallbackName = typeof validationFields.name !== "string" || !validationFields.name.trim();

  if (usesFallbackName) validationFields.name = "Unnamed Persona";
  const topLevelPaintFields = ["nameColor", "dialogueColor", "boxColor"] as const;
  for (const field of topLevelPaintFields) {
    if (
      typeof validationFields[field] === "string" &&
      !personaLocalPaintSchema.safeParse(validationFields[field]).success
    ) {
      delete validationFields[field];
    }
  }
  const trackerCardColors = validationFields.trackerCardColors;
  if (trackerCardColors && typeof trackerCardColors === "object" && !Array.isArray(trackerCardColors)) {
    const repairedTrackerCardColors = { ...(trackerCardColors as Record<string, unknown>) };
    let removedTrackerPaint = false;
    for (const field of topLevelPaintFields) {
      if (
        typeof repairedTrackerCardColors[field] === "string" &&
        !personaLocalPaintSchema.safeParse(repairedTrackerCardColors[field]).success
      ) {
        delete repairedTrackerCardColors[field];
        removedTrackerPaint = true;
      }
    }
    if (removedTrackerPaint) validationFields.trackerCardColors = repairedTrackerCardColors;
  }

  const parsed = personaCreateInputSchema.safeParse(validationFields);
  if (!parsed.success) throw new Error("Persona export invariant failed after salvage");

  const { name, description, extra } = encodePersonaCreate(parsed.data);
  const row: Record<string, unknown> = { ...persona, ...extra, name, description };
  // Export the public boolean contract rather than the storage-only text flag
  // so compatible and native Persona payloads can be imported unchanged.
  row.cardFieldAlternatives = parsed.data.cardFieldAlternatives ?? [];
  row.versioningEnabled = parsed.data.versioningEnabled ?? true;
  // Same text-column-to-boolean conversion for the image-appearance toggle
  // (#7053): `row` is spread from the raw row above, so without this the export
  // carries "false" and the re-import fails schema validation.
  row.imageAppearanceEnabled = parsed.data.imageAppearanceEnabled ?? false;
  // The tracker fields as a list; a card without them exports no key.
  if (parsed.data.trackerCustomFieldDefaults?.length)
    row.trackerCustomFieldDefaults = parsed.data.trackerCustomFieldDefaults;
  else delete row.trackerCustomFieldDefaults;
  // The wardrobe as an object, not the storage column's JSON string (#10239); the callers embed its pictures.
  row.wardrobe = parsed.data.wardrobe ?? { items: [] };
  // Never restore raw rejected top-level paint over the repaired export copy.
  for (const field of topLevelPaintFields) if (!Object.hasOwn(parsed.data, field)) delete row[field];
  return { row, usesFallbackName };
}

type ExportBudget = { remainingBytes: number };
type CardExportRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createCharactersStorage>["getById"]>>>;
type PersonaExportRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createCharactersStorage>["getPersona"]>>>;
export type CardBulkExportFormat = ExportFormat | "compatible-png";

/**
 * Builds a Chara Card V2 PNG with the card's avatar baked in (works for characters and personas). Sprites go in
 * only when asked for: a Compatible card is for other apps, and a sprite set can make it many megabytes (panel 7
 * p10-07). Native keeps them always.
 */
export async function buildCardPngBuffer(
  char: CardExportRow,
  budget?: ExportBudget,
  { includeSprites = false }: { includeSprites?: boolean } = {},
): Promise<{ name: string; buffer: Buffer } | { limitExceeded: true }> {
  const sprites = includeSprites ? await readSpritesForId(char.id, true) : [];
  if (!sprites) return { limitExceeded: true };
  const charData = await embedCardReferenceImages(JSON.parse(char.data), budget);
  const v2Envelope = buildCompatibleCharacterExport(charData, sprites, {
    comment: char.comment,
    keepOnboarding: true,
    ...(includeSprites ? { spriteCatalog: await readOptionalSpriteCatalog(char.id) } : {}),
  });
  let pngBuffer = await readAvatarAsPng(char.avatarPath);
  // The card picture is the avatar as Marinara shows it: a crop chosen in the editor (a square of the source)
  // is applied, so the framing survives on Chub and SillyTavern (Nov 30 panel p3-01). No crop, or an old
  // zoom-style crop, exports the picture whole as before.
  if (char.avatarPath) {
    const uncropped = pngBuffer;
    pngBuffer = await applyAvatarCropForExport(pngBuffer, charData?.extensions?.avatarCrop);
    // The picture now is the crop, so the card must not carry it too: re-importing would crop twice.
    const envelopeExtensions = (v2Envelope as { data?: { extensions?: Record<string, unknown> } }).data?.extensions;
    if (pngBuffer !== uncropped && envelopeExtensions) delete envelopeExtensions.avatarCrop;
  }
  const charaBase64 = Buffer.from(JSON.stringify(v2Envelope), "utf-8").toString("base64");

  const resultPng = injectTextChunk(pngBuffer, "chara", charaBase64);
  return {
    name: String(charData.name || (char.library === "persona" ? "persona" : "character")),
    buffer: Buffer.from(resultPng),
  };
}

/** One file of a bulk export, read only as the ZIP is sent (#7115). */
async function characterExportFile(
  db: DB,
  char: CardExportRow,
  index: number,
  format: CardBulkExportFormat,
  budget: ExportBudget,
  includeSprites = false,
) {
  if (format === "compatible-png") {
    const built = await buildCardPngBuffer(char, budget, { includeSprites });
    if ("buffer" in built) {
      return {
        stem: toSafeExportName(built.name, `character-${index + 1}`),
        extension: "png",
        content: singleChunk(built.buffer),
      };
    }
    // Sprite collection exceeded PNG limit: fall back to compatible JSON for this card.
    const charData = await embedCardReferenceImages(JSON.parse(char.data), budget);
    return {
      stem: toSafeExportName(String(charData.name ?? "character"), `character-${index + 1}`),
      extension: "json",
      content: singleChunk(
        JSON.stringify(buildCompatibleCharacterExport(charData, [], { comment: char.comment }), null, 2),
      ),
    };
  }
  const charData = await embedCardReferenceImages(JSON.parse(char.data), budget);
  return {
    stem: toSafeExportName(String(charData.name ?? "character"), `character-${index + 1}`),
    extension: format === "compatible" ? "json" : "marinara.json",
    content:
      format === "compatible"
        ? singleChunk(JSON.stringify(buildCompatibleCharacterExport(charData, [], { comment: char.comment }), null, 2))
        : streamNativeExport(
            await buildNativeCharacterExport(db, char, charData, createCharacterGalleryStorage(db)),
            2,
          ),
  };
}

async function personaExportFile(
  db: DB,
  persona: PersonaExportRow,
  index: number,
  format: CardBulkExportFormat,
  budget: ExportBudget,
  cardRow?: CardExportRow | null,
  includeSprites = false,
) {
  if (format === "compatible-png") {
    const row = cardRow ?? (await createCharactersStorage(db).getById(persona.id));
    if (row) {
      const built = await buildCardPngBuffer(row, budget, { includeSprites });
      if ("buffer" in built) {
        return {
          stem: toSafeExportName(built.name, `unnamed-persona-${index + 1}`),
          extension: "png",
          content: singleChunk(built.buffer),
        };
      }
    }
  }
  const canonical = canonicalizePersonaForExport(persona);
  canonical.row = await embedExportedWardrobeImages(canonical.row, budget);
  const useCompatible = format === "compatible" || format === "compatible-png";
  return {
    stem: toSafeExportName(
      canonical.usesFallbackName ? "" : String(canonical.row.name),
      `unnamed-persona-${index + 1}`,
    ),
    extension: useCompatible ? "json" : "marinara.json",
    content: useCompatible
      ? singleChunk(JSON.stringify(buildCompatiblePersonaExport(canonical.row), null, 2))
      : streamNativeExport(await buildNativePersonaExport(db, canonical.row, createPersonaGalleryStorage(db)), 2),
  };
}

/**
 * A single card download: the name it is saved as (already URL-encoded for the Content-Disposition header), and the
 * Compatible card, or the native export, built only once the route has set that header.
 */
export type CardExportDownload =
  { filename: string; compatible: unknown } | { filename: string; native: () => Promise<NativeExport> };

/** A single persona export, the file `/personas/:id/export` sends. */
export async function personaExportDownload(
  db: DB,
  persona: PersonaExportRow,
  compatible: boolean,
): Promise<CardExportDownload> {
  const canonical = canonicalizePersonaForExport(persona);
  const row = await embedExportedWardrobeImages(canonical.row);
  const filename = `${encodeURIComponent(toSafeExportName(canonical.usesFallbackName ? "" : String(canonical.row.name), "unnamed-persona"))}.${compatible ? "json" : "marinara.json"}`;
  if (compatible) return { filename, compatible: buildCompatiblePersonaExport(row) };
  return { filename, native: () => buildNativePersonaExport(db, row, createPersonaGalleryStorage(db)) };
}

/** A card exports in its own library's format (#10015, one door), so it imports back into the same library. */
export async function cardExportDownload(
  db: DB,
  char: CardExportRow,
  compatible: boolean,
): Promise<CardExportDownload> {
  if (char.library === "persona") {
    const persona = await createCharactersStorage(db).getPersona(char.id);
    if (persona) return personaExportDownload(db, persona, compatible);
  }
  const charData = await embedCardReferenceImages(JSON.parse(char.data));
  const filename = `${encodeURIComponent(charData.name || "character")}.${compatible ? "json" : "marinara.json"}`;
  if (compatible)
    return { filename, compatible: buildCompatibleCharacterExport(charData, [], { comment: char.comment }) };
  return { filename, native: () => buildNativeCharacterExport(db, char, charData, createCharacterGalleryStorage(db)) };
}

/** The ZIP name and the files of a bulk export; null when none of `ids` is a card. */
export async function cardBulkExport(db: DB, ids: string[], format: CardBulkExportFormat, includeSprites = false) {
  const storage = createCharactersStorage(db);
  // Each card in its own library's format (#10015, one door). A batch of personas only is named like the persona
  // route's; any other batch, mixed ones included, like a character batch.
  const cards: Array<
    { kind: "character"; row: CardExportRow } | { kind: "persona"; row: PersonaExportRow; cardRow: CardExportRow }
  > = [];
  for (const id of ids) {
    const char = await storage.getById(id);
    if (!char) continue;
    const persona = char.library === "persona" ? await storage.getPersona(id) : null;
    cards.push(persona ? { kind: "persona", row: persona, cardRow: char } : { kind: "character", row: char });
  }
  if (cards.length === 0) return null;

  // Each file, and each image inside it, is read only as the ZIP is sent (#7115).
  const exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES };
  const files = (async function* () {
    for (const [index, card] of cards.entries()) {
      yield card.kind === "persona"
        ? await personaExportFile(db, card.row, index, format, exportBudget, card.cardRow, includeSprites)
        : await characterExportFile(db, card.row, index, format, exportBudget, includeSprites);
    }
  })();
  const batch = cards.every((card) => card.kind === "persona") ? "personas" : "characters";
  const zipPrefix =
    format === "compatible-png" ? "compatible-png" : format === "compatible" ? "compatible" : "marinara";
  return { zipName: `${zipPrefix}-${batch}.zip`, files };
}

/** The ZIP name and the files of a persona bulk export; null when none of `ids` is a persona. */
export async function personaBulkExport(db: DB, ids: string[], format: CardBulkExportFormat, includeSprites = false) {
  const storage = createCharactersStorage(db);
  const personas = [];
  for (const id of ids) {
    const persona = await storage.getPersona(id);
    if (persona) personas.push(persona);
  }
  if (personas.length === 0) return null;

  // Each file, and each image inside it, is read only as the ZIP is sent (#7115).
  const exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES };
  const files = (async function* () {
    for (const [index, persona] of personas.entries()) {
      yield await personaExportFile(db, persona, index, format, exportBudget, null, includeSprites);
    }
  })();
  const zipPrefix =
    format === "compatible-png" ? "compatible-png" : format === "compatible" ? "compatible" : "marinara";
  return { zipName: `${zipPrefix}-personas.zip`, files };
}
