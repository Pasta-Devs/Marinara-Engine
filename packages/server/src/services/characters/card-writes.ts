// Creating, saving and deleting cards in either library (#10015, one door), the persona route's flat saves, tracker
// colours and avatar uploads. Moved out of routes/characters.routes.ts (#10605): each function takes the request's
// parameters and body as the route received them and returns the answer or a refusal; the route sends it.
import {
  base64ToBytes,
  canonicalizeLegacyPersonaInput,
  createCharacterSchema,
  personaCreateInputSchema,
  personaUpdateInputSchema,
  updateCharacterSchema,
  type CharacterData,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { extensionFromImageMime, isAllowedImageBuffer } from "../../utils/security.js";
import {
  createCharactersStorage,
  flatPersonaRow,
  type PersonaCardRow,
  withCardUpdateQueue,
  withPersonaUpdateQueue,
} from "../storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { createNoodleStorage } from "../storage/noodle.storage.js";
import { withCardLock } from "../storage/card-library-folders.js";
import { encodePersonaCreate, encodePersonaUpdate, projectPersona } from "../personas/persona-projector.js";
import { personaWriteFromEncoded } from "../personas/persona-card-storage.js";
import { normalizeTimestampOverrides } from "../import/import-timestamps.js";
import { removeAvatarOwner } from "../avatars/storage.js";
import { unlinkGalleryFileIfUnreferenced } from "../image/gallery-file-lifecycle.js";
import {
  collectCharacterAvatarPaths,
  mutateAvatarReferencesAndCleanup,
  removeUnattachedAvatarFile,
} from "../image/avatar-file-lifecycle.js";
import { removeCardGalleryFolders } from "../../platform/card-media-files.js";
import { openMediaStore } from "../../platform/media-store.js";
import {
  applyTrackerCardColorsWrite,
  buildTrackerCardPortraitClear,
  isTrackerCardClear,
  mergePersonaTrackerCardColors,
  normalizedCardDataUpdate,
  refusedCardExtensionWrite,
  validateCharacterGalleryReferences,
  withCanonicalCardExtensions,
  type TrackerCardColorsWrite,
} from "./card-extensions.js";
import { refuse } from "./card-refusal.js";

/** The REST contract stays the flat `Persona` until the client reads cards (#10015 D4). */
export function personaApi(row: PersonaCardRow) {
  return projectPersona(flatPersonaRow(row));
}

const PATH_SAFE_ID_RE = /^[A-Za-z0-9_-]+$/;

/**
 * Create a card in either library (#10015, one door). `library: "persona"` starts from every persona default and
 * runs the persona codec, as `POST /personas` does; colours are checked for both libraries.
 */
export async function createCard(db: DB, rawBody: unknown) {
  const storage = createCharactersStorage(db);
  const input = createCharacterSchema.parse(rawBody);
  const body = rawBody as Record<string, unknown>;
  const library = body.library === undefined ? "character" : body.library;
  if (library !== "character" && library !== "persona") {
    return refuse(400, 'library must be "character" or "persona"');
  }
  const refused = refusedCardExtensionWrite(undefined, input.data.extensions);
  if (refused) return refuse(400, refused);
  const avatarPath = typeof body.avatarPath === "string" ? body.avatarPath : undefined;
  const comment = typeof body.comment === "string" ? body.comment : undefined;
  const timestampOverrides = normalizeTimestampOverrides({ createdAt: body.createdAt, updatedAt: body.updatedAt });
  if (library === "persona") {
    // The sent card over the persona defaults, not the character defaults the create schema fills in.
    const created = await storage.createPersona(
      { data: withCanonicalCardExtensions(parseJsonRecord(body.data), undefined), comment, avatarPath },
      { timestampOverrides },
    );
    return created ? storage.getById(created.id) : refuse(500, "Created card could not be loaded");
  }
  return storage.create(withCanonicalCardExtensions(input.data, undefined), avatarPath, timestampOverrides, comment);
}

/** Save a card (`PATCH /characters/:id`), in either library. */
export async function saveCard(db: DB, id: string, rawBody: unknown) {
  const storage = createCharactersStorage(db);
  const characterGallery = createCharacterGalleryStorage(db);
  const body = rawBody as Record<string, unknown>;
  const update = updateCharacterSchema.parse(rawBody);
  const avatarPath = typeof body.avatarPath === "string" ? body.avatarPath : undefined;
  const comment = typeof body.comment === "string" ? body.comment : undefined;
  const versionSource = typeof body.versionSource === "string" ? body.versionSource : undefined;
  const versionReason = typeof body.versionReason === "string" ? body.versionReason : undefined;
  const skipVersionSnapshot = body.skipVersionSnapshot === true;
  const bumpVersion = body.bumpVersion === true;
  // Bulk summary generation sets this so a summary saved while generation was
  // in flight wins. Checked inside the per-character queue to stay atomic.
  const requireEmptySummary = body.requireEmptySummary === true;
  const characterDataUpdate = update.data ?? {};
  const result = await withCardUpdateQueue(id, async () => {
    const current = await storage.getById(id);
    const currentData = current ? (parseJsonRecord(current.data) as Partial<CharacterData>) : undefined;
    if (requireEmptySummary) {
      if (typeof currentData?.summary === "string" && currentData.summary.trim()) return "summary-exists" as const;
    }
    if (!current) return null;
    const refused = refusedCardExtensionWrite(currentData?.extensions ?? {}, characterDataUpdate.extensions);
    if (refused) return { refused };
    const validatedDataUpdate = await validateCharacterGalleryReferences(
      id,
      normalizedCardDataUpdate(characterDataUpdate, currentData?.extensions),
      (imageId) => characterGallery.getById(imageId),
    );
    return storage.update(id, validatedDataUpdate, avatarPath, {
      comment,
      versionSource,
      versionReason,
      skipVersionSnapshot,
      bumpVersion,
    });
  });
  if (result === "summary-exists") return refuse(409, "Character already has a summary");
  if (!result) return refuse(404, "Character not found");
  if ("refused" in result) return refuse(400, result.refused);
  return result;
}

/** A tracker-card paint or portrait write to a card, kept out of its version history. Null when there is no card. */
export async function writeCardTrackerCardColors(db: DB, id: string, write: TrackerCardColorsWrite) {
  const storage = createCharactersStorage(db);
  return withCardUpdateQueue(id, async () => {
    const char = await storage.getById(id);
    if (!char) return null;
    const currentExtensions = parseJsonRecord(parseJsonRecord(char.data).extensions);
    const trackerCardColors = JSON.stringify(applyTrackerCardColorsWrite(currentExtensions.trackerCardColors, write));
    return storage.update(id, { extensions: { trackerCardColors } } as unknown as Partial<CharacterData>, undefined, {
      skipVersionSnapshot: true,
      versionSource: "settings-tracker-card-colors",
      mergeExtensions: true,
    });
  });
}

/**
 * Delete a card from either library (#10015, one door): it moves to Recently deleted. `library` keeps the persona
 * route's guard: a character id there stays "not found". Queue first, then the card lock (so a Move can't rename the
 * card's folders while the delete runs). False when there is no such card.
 */
export async function deleteCard(db: DB, id: string, library?: "persona") {
  const storage = createCharactersStorage(db);
  return withCardUpdateQueue(id, () =>
    withCardLock(id, async () => {
      const card = await storage.getById(id);
      if (!card || (library && card.library !== library)) {
        return false;
      }
      // It goes to Recently deleted with its links and files (QC panel 7 p2-01); purgeCard removes it for good.
      await storage.trash(id);
      return true;
    }),
  );
}

/**
 * Remove a card in Recently deleted for good: one storage `remove`, both avatar-model owners and both Noodle
 * account kinds, since the card may have been moved since it was made, then its gallery files and folders.
 */
export async function purgeCard(db: DB, id: string): Promise<boolean> {
  const storage = createCharactersStorage(db);
  const characterGallery = createCharacterGalleryStorage(db);
  return withCardUpdateQueue(id, () =>
    withCardLock(id, async () => {
      const card = await storage.getByIdIncludingTrashed(id);
      if (!card?.deletedAt) return false;
      const galleryImages = await characterGallery.listByCharacterId(id);
      await mutateAvatarReferencesAndCleanup({
        db,
        collectAvatarPaths: () => collectCharacterAvatarPaths(db, [id]),
        mutateReferences: () => storage.remove(id),
      });
      for (const ownerType of ["character", "persona"] as const) {
        await removeAvatarOwner({ ownerType, ownerId: id }).catch((err) =>
          logger.warn(err, "Failed to remove the avatar model of deleted card %s", id),
        );
      }
      // Otherwise the card's Noodle account and posts stay in the timeline forever as a ghost (issue #4295).
      for (const kind of ["character", "persona"] as const) {
        try {
          await createNoodleStorage(db).deleteAccountByEntity(kind, id);
        } catch (err) {
          logger.error(err, "Failed to clean up the %s Noodle account of deleted card %s", kind, id);
        }
      }
      for (const image of galleryImages) {
        await unlinkGalleryFileIfUnreferenced({ db, filePath: image.filePath });
      }
      await removeCardGalleryFolders(db, id);
      return true;
    }),
  );
}

/** A new avatar for a character card, sent as a data URL or raw base64, optionally with the card's data. */
export async function uploadCardAvatar(db: DB, rawId: string, rawBody: unknown) {
  const storage = createCharactersStorage(db);
  const characterGallery = createCharacterGalleryStorage(db);
  const id = PATH_SAFE_ID_RE.exec(rawId)?.[0];
  if (!id) return refuse(400, "Invalid character ID");
  const char = await storage.getById(id);
  if (!char) return refuse(404, "Character not found");

  const body = rawBody as { avatar?: string; filename?: string; data?: unknown };
  if (!body.avatar) {
    return refuse(400, "No avatar data provided");
  }

  // avatar is a base64 data URL or raw base64
  let base64 = body.avatar;
  let ext = "png";
  if (base64.startsWith("data:")) {
    const match = base64.match(/^data:image\/([\w+]+);base64,/);
    if (match?.[1]) {
      ext = match[1].replace("+xml", "");
      base64 = base64.slice(base64.indexOf(",") + 1);
    }
  }
  const imageBuffer = base64ToBytes(base64);
  const imageInfo = isAllowedImageBuffer(imageBuffer, `.${ext}`);
  if (!imageInfo) return refuse(400, "Unsupported or invalid avatar image");
  ext = extensionFromImageMime(imageInfo.mimeType);

  const avatars = openMediaStore("avatars");
  const filename = `character-${id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const filepath = avatars.pathOf(filename);
  const avatarPath = `/api/avatars/file/${filename}`;
  try {
    await avatars.write(filename, imageBuffer);
    const parsedData = body.data === undefined ? {} : (updateCharacterSchema.parse({ data: body.data }).data ?? {});
    const sentExtensions = parseJsonRecord(parsedData.extensions);
    // A new picture drops the crop framed for the old one, unless this request sets the crop itself.
    const characterData = Object.hasOwn(sentExtensions, "avatarCrop")
      ? parsedData
      : { ...parsedData, extensions: { ...sentExtensions, avatarCrop: null } };
    const updated = await withCardUpdateQueue(id, async () => {
      const current = await storage.getById(id);
      const currentExtensions = current ? (parseJsonRecord(current.data).extensions ?? {}) : undefined;
      const refused = refusedCardExtensionWrite(currentExtensions, characterData.extensions);
      if (refused) return { refused };
      const canonicalData = withCanonicalCardExtensions(characterData, currentExtensions);
      const validatedData = await validateCharacterGalleryReferences(id, canonicalData, (imageId) =>
        characterGallery.getById(imageId),
      );
      // The first picture of a card nobody has saved since creating it (the New character window's avatar)
      // is part of creating it, not an edit worth a history entry.
      // A request that only frames the new picture (the window's default crop for a tall picture) counts as that too.
      const onlyFramesPicture =
        body.data !== undefined &&
        Object.keys(parsedData).length === 1 &&
        Object.keys(sentExtensions).length === 1 &&
        Object.hasOwn(sentExtensions, "avatarCrop");
      const firstAvatarOfNewCard =
        (body.data === undefined || onlyFramesPicture) &&
        !char.avatarPath &&
        (char.createdAt ?? "") === (char.updatedAt ?? "");
      return storage.update(id, validatedData, avatarPath, {
        versionReason: body.data === undefined ? "Avatar update" : "Character card and avatar update",
        skipVersionSnapshot: firstAvatarOfNewCard,
      });
    });
    if (!updated || "refused" in updated) {
      await removeUnattachedAvatarFile({ avatarPath });
      return updated ? refuse(400, updated.refused) : refuse(404, "Character not found");
    }
    return updated;
  } catch (error) {
    await removeUnattachedAvatarFile({ filePath: filepath });
    throw error;
  }
}

/** Create a persona (`POST /personas`) from the flat persona shape. */
export async function createPersonaCard(db: DB, rawBody: unknown) {
  const parsed = personaCreateInputSchema.safeParse(canonicalizeLegacyPersonaInput(rawBody));
  if (!parsed.success) return refuse(400, "Invalid persona payload", { issues: parsed.error.issues });
  const { createdAt, updatedAt, ...input } = parsed.data;
  const { name, description, extra } = encodePersonaCreate(input);
  const created = await createCharactersStorage(db).createPersona(
    personaWriteFromEncoded({ ...extra, name, description }),
    {
      timestampOverrides: normalizeTimestampOverrides({ createdAt, updatedAt }),
    },
  );
  if (!created) return refuse(500, "Created persona could not be loaded");
  return personaApi(created);
}

/** Save a persona (`PATCH /personas/:id`) from the flat persona shape. */
export async function updatePersonaCard(db: DB, id: string, rawBody: unknown) {
  const storage = createCharactersStorage(db);
  const personaGallery = createPersonaGalleryStorage(db);
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return refuse(400, "Persona update must be a JSON object");
  }
  const raw = rawBody as Record<string, unknown>;
  const rawTrackerCardColors = raw.trackerCardColors;
  const completeReset = rawTrackerCardColors === "";
  const hasCharacterSheetImageId = Object.hasOwn(raw, "characterSheetImageId");
  const hasUseCharacterSheetAsReference = Object.hasOwn(raw, "useCharacterSheetAsReference");
  const characterSheetImageId = raw.characterSheetImageId;
  if (hasCharacterSheetImageId && characterSheetImageId !== null && typeof characterSheetImageId !== "string") {
    return refuse(400, "characterSheetImageId must be a string or null");
  }
  let useCharacterSheetAsReference: "true" | "false" | undefined;
  if (hasUseCharacterSheetAsReference) {
    const enabled = raw.useCharacterSheetAsReference;
    if (typeof enabled === "boolean") useCharacterSheetAsReference = String(enabled) as "true" | "false";
    else if (enabled === "true" || enabled === "false") useCharacterSheetAsReference = enabled;
    else return refuse(400, "useCharacterSheetAsReference must be a boolean");
  }

  const parsed = personaUpdateInputSchema.safeParse(canonicalizeLegacyPersonaInput(raw));
  if (!parsed.success) return refuse(400, "Invalid persona update", { issues: parsed.error.issues });
  const body = parsed.data;
  // Labels the version snapshot this update creates, like the character PATCH route.
  const versionOptions = {
    versionSource: typeof raw.versionSource === "string" ? raw.versionSource : undefined,
    versionReason: typeof raw.versionReason === "string" ? raw.versionReason : undefined,
    skipVersionSnapshot: raw.skipVersionSnapshot === true,
    bumpVersion: raw.bumpVersion === true,
  };
  // Save version with nothing else changed still raises the number.
  if (
    Object.keys(body).length === 0 &&
    !hasCharacterSheetImageId &&
    !hasUseCharacterSheetAsReference &&
    !versionOptions.bumpVersion
  ) {
    const current = await storage.getPersona(id);
    if (!current) return refuse(404, "Persona not found");
    return personaApi(current);
  }

  const updated = await withPersonaUpdateQueue(id, async () => {
    let galleryFields: {
      characterSheetImageId?: string | null;
      useCharacterSheetAsReference?: "true" | "false";
    } = hasUseCharacterSheetAsReference ? { useCharacterSheetAsReference } : {};
    if (hasCharacterSheetImageId) {
      const imageId = typeof characterSheetImageId === "string" ? characterSheetImageId : null;
      const image = imageId ? await personaGallery.getById(imageId) : null;
      galleryFields =
        image && image.personaId === id
          ? { ...galleryFields, characterSheetImageId: imageId }
          : { characterSheetImageId: null, useCharacterSheetAsReference: "false" };
    }
    if (!Object.hasOwn(body, "trackerCardColors") || completeReset) {
      return storage.updatePersona(
        id,
        personaWriteFromEncoded({ ...encodePersonaUpdate(body), ...galleryFields }),
        versionOptions,
      );
    }
    const current = await storage.getPersona(id);
    if (!current) return null;
    const trackerCardColors = isTrackerCardClear(body.trackerCardColors)
      ? buildTrackerCardPortraitClear(flatPersonaRow(current).trackerCardColors)
      : mergePersonaTrackerCardColors(
          flatPersonaRow(current).trackerCardColors,
          body.trackerCardColors as Record<string, unknown>,
        );
    return storage.updatePersona(
      id,
      personaWriteFromEncoded({ ...encodePersonaUpdate({ ...body, trackerCardColors }), ...galleryFields }),
      versionOptions,
    );
  });
  if (!updated) return refuse(404, "Persona not found");
  return personaApi(updated);
}

/** A tracker-card paint or portrait write to a persona, kept out of its version history. Null when there is none. */
export async function writePersonaTrackerCardColors(db: DB, id: string, write: TrackerCardColorsWrite) {
  const storage = createCharactersStorage(db);
  return withCardUpdateQueue(id, async () => {
    const current = await storage.getPersona(id);
    if (!current) return null;
    const next = applyTrackerCardColorsWrite(flatPersonaRow(current).trackerCardColors, write);
    return storage.updatePersona(id, personaWriteFromEncoded({ trackerCardColors: JSON.stringify(next) }), {
      skipVersionSnapshot: true,
    });
  });
}

/** A new avatar for a persona, sent as a data URL or raw base64. */
export async function uploadPersonaAvatar(db: DB, id: string, rawBody: unknown) {
  const storage = createCharactersStorage(db);
  const body = rawBody as { avatar?: string; filename?: string };
  if (!body.avatar) return refuse(400, "No avatar data");
  let base64 = body.avatar;
  let hintedExt = ".png";
  if (base64.startsWith("data:")) {
    const match = base64.match(/^data:image\/([\w+]+);base64,/);
    if (match?.[1]) hintedExt = `.${match[1].replace("+xml", "")}`;
  }
  if (base64.includes(",")) base64 = base64.split(",")[1]!;
  const imageBuffer = base64ToBytes(base64);
  const imageInfo = isAllowedImageBuffer(imageBuffer, hintedExt);
  if (!imageInfo) return refuse(400, "Unsupported or invalid avatar image");
  if (!(await storage.getPersona(id))) {
    return refuse(404, "Persona not found");
  }
  const filename = `persona-${id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${imageInfo.ext}`;
  const avatarPath = `/api/avatars/file/${filename}`;
  try {
    await openMediaStore("avatars").write(filename, imageBuffer);
    const updated = await withPersonaUpdateQueue(id, () =>
      storage.updatePersona(id, personaWriteFromEncoded({ avatarPath, avatarCrop: "" }), {
        versionReason: "Avatar update",
      }),
    );
    if (!updated) {
      await removeUnattachedAvatarFile({ avatarPath });
      return refuse(404, "Persona not found");
    }
    return personaApi(updated);
  } catch (error) {
    await removeUnattachedAvatarFile({ avatarPath });
    throw error;
  }
}
