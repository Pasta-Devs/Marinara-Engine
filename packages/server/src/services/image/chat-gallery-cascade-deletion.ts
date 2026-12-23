import { sha256Hex } from "../../utils/sha256.js";
import { basename } from "../../utils/posix-path.js";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { openMediaStore, type MediaStore } from "../../platform/media-store.js";
import { readFileBytes } from "../../platform/files.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import {
  chatImagesReferenceFile,
  resolveStoredGalleryFile,
  unlinkGalleryFileIfUnreferenced,
} from "./gallery-file-lifecycle.js";

const LEGACY_COPY_CREATION_WINDOW_MS = 60_000;

type ChatGalleryImage = {
  id: string;
  chatId: string;
  filePath: string;
  prompt: string;
  provider: string;
  model: string;
  width: number | null;
  height: number | null;
  createdAt: string;
};

type EntityGalleryImage = {
  id: string;
  filePath: string;
  sourceChatImageId: string | null;
  prompt: string;
  provider: string;
  model: string;
  width: number | null;
  height: number | null;
  createdAt: string;
};

export type ChatGalleryCascadeDeletionResult = {
  characterCopiesRemoved: number;
  personaCopiesRemoved: number;
  filesRemoved: number;
};

/** The stored path as the gallery's media store takes it, or null when it leads out of the gallery. */
function resolveSafeGalleryPath(galleryRoot: string, relativePath: string): string | null {
  return resolveStoredGalleryFile(relativePath, galleryRoot)?.path ?? null;
}

function legacyCandidateWindow(source: ChatGalleryImage) {
  const createdAt = Date.parse(source.createdAt);
  if (!Number.isFinite(createdAt)) return null;
  return {
    createdAfter: new Date(createdAt - LEGACY_COPY_CREATION_WINDOW_MS).toISOString(),
    createdBefore: new Date(createdAt + LEGACY_COPY_CREATION_WINDOW_MS).toISOString(),
    prompt: source.prompt,
    provider: source.provider,
    model: source.model,
    width: source.width,
    height: source.height,
  };
}

function matchingLegacyMetadata(source: ChatGalleryImage, candidate: EntityGalleryImage): boolean {
  if (candidate.sourceChatImageId) return false;
  // Legacy copies were separate files. A row on the chat picture's own file was assigned to the
  // character/persona by hand, so it stays when the chat picture is deleted.
  if (candidate.filePath === source.filePath) return false;
  const sourceCreatedAt = Date.parse(source.createdAt);
  const candidateCreatedAt = Date.parse(candidate.createdAt);
  if (
    !Number.isFinite(sourceCreatedAt) ||
    !Number.isFinite(candidateCreatedAt) ||
    Math.abs(sourceCreatedAt - candidateCreatedAt) > LEGACY_COPY_CREATION_WINDOW_MS
  ) {
    return false;
  }
  return (
    candidate.prompt === source.prompt &&
    candidate.provider === source.provider &&
    candidate.model === source.model &&
    candidate.width === source.width &&
    candidate.height === source.height
  );
}

// Read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
// (platform-web/device-files.ts), and the callers would take that refusal for a file that is no copy.
async function fileDigest(gallery: MediaStore, filePath: string): Promise<string> {
  return sha256Hex(await readFileBytes(gallery.pathOf(filePath)));
}

async function exactFileCopy(
  gallery: MediaStore,
  sourcePath: string,
  candidatePath: string,
  sourceDigest: string,
): Promise<boolean> {
  try {
    const candidate = gallery.statSync(candidatePath);
    if (!candidate || candidate.size !== gallery.statSync(sourcePath)?.size) return false;
    return (await fileDigest(gallery, candidatePath)) === sourceDigest;
  } catch {
    return false;
  }
}

function uniqueRows<T extends { id: string }>(rows: readonly T[]): T[] {
  return Array.from(new Map(rows.map((row) => [row.id, row])).values());
}

function existingChatGalleryFiles(
  galleryRoot: string,
  image: ChatGalleryImage,
): Array<{ relativePath: string; storePath: string }> {
  const gallery = openMediaStore("gallery", galleryRoot);
  const filename = basename(image.filePath.replace(/\\/g, "/"));
  const candidates = new Set([image.filePath, `${image.chatId}/${filename}`]);
  return Array.from(candidates).flatMap((candidate) => {
    const resolved = resolveSafeGalleryPath(galleryRoot, candidate);
    return resolved !== null && gallery.existsSync(resolved) ? [{ relativePath: candidate, storePath: resolved }] : [];
  });
}

async function legacyExactCopies(
  galleryRoot: string,
  source: ChatGalleryImage,
  sourcePath: string | undefined,
  candidates: readonly EntityGalleryImage[],
): Promise<EntityGalleryImage[]> {
  if (sourcePath === undefined) return [];
  const gallery = openMediaStore("gallery", galleryRoot);
  let sourceDigest: string;
  try {
    sourceDigest = await fileDigest(gallery, sourcePath);
  } catch (error) {
    logger.warn(error, "[gallery/delete] Could not fingerprint legacy source image %s", source.id);
    return [];
  }
  const copies: EntityGalleryImage[] = [];
  for (const candidate of candidates) {
    if (!matchingLegacyMetadata(source, candidate)) continue;
    const candidatePath = resolveSafeGalleryPath(galleryRoot, candidate.filePath);
    if (candidatePath !== null && (await exactFileCopy(gallery, sourcePath, candidatePath, sourceDigest))) {
      copies.push(candidate);
    }
  }
  return copies;
}

/**
 * Delete an explicit chat-gallery image together with generated character and
 * persona references, plus exact legacy copies. Deleting a whole chat
 * intentionally does not use this path, so entity galleries remain available
 * when chat history is removed.
 */
export async function prepareChatGalleryImageDeletion(input: {
  db: DB;
  image: ChatGalleryImage;
  /** Test-only filesystem override. */
  galleryRoot?: string;
}) {
  const galleryRoot = input.galleryRoot ?? dataPath(DATA_DIR, "gallery");
  const characterGallery = createCharacterGalleryStorage(input.db);
  const personaGallery = createPersonaGalleryStorage(input.db);
  // A branch reuses these bytes. Legacy copies have no source ID, so a metadata/hash
  // match cannot establish that they belong to the row being deleted.
  const legacyWindow = (await chatImagesReferenceFile(input.db, input.image.filePath, input.image.chatId))
    ? null
    : legacyCandidateWindow(input.image);
  const [linkedCharacterCopies, linkedPersonaCopies, legacyCharacterImages, legacyPersonaImages] = await Promise.all([
    characterGallery.listBySourceChatImageId(input.image.id),
    personaGallery.listBySourceChatImageId(input.image.id),
    legacyWindow ? characterGallery.listLegacyCandidates(legacyWindow) : [],
    legacyWindow ? personaGallery.listLegacyCandidates(legacyWindow) : [],
  ]);

  const chatFiles = existingChatGalleryFiles(galleryRoot, input.image);
  const sourcePath = chatFiles[0]?.storePath;
  const characterCopies = uniqueRows([
    ...linkedCharacterCopies,
    ...(await legacyExactCopies(galleryRoot, input.image, sourcePath, legacyCharacterImages)),
  ]);
  const personaCopies = uniqueRows([
    ...linkedPersonaCopies,
    ...(await legacyExactCopies(galleryRoot, input.image, sourcePath, legacyPersonaImages)),
  ]);

  const filePaths = new Set(chatFiles.map((file) => file.relativePath));
  for (const copy of [...characterCopies, ...personaCopies]) {
    const filePath = resolveSafeGalleryPath(galleryRoot, copy.filePath);
    if (filePath !== null) filePaths.add(copy.filePath);
    else
      logger.warn(
        "[gallery/delete] Skipped unsafe linked gallery path for image %s while deleting chat image %s",
        copy.id,
        input.image.id,
      );
  }

  const removeMetadata = async (tx: DB) => {
    const txGallery = createGalleryStorage(tx);
    const txCharacterGallery = createCharacterGalleryStorage(tx);
    const txPersonaGallery = createPersonaGalleryStorage(tx);
    for (const copy of characterCopies) await txCharacterGallery.remove(copy.id);
    for (const copy of personaCopies) await txPersonaGallery.remove(copy.id);
    await txGallery.remove(input.image.id);
  };

  const cleanupFiles = async () => {
    let filesRemoved = 0;
    for (const filePath of filePaths) {
      try {
        if (await unlinkGalleryFileIfUnreferenced({ db: input.db, filePath, galleryRoot })) filesRemoved += 1;
      } catch (error) {
        // Metadata has committed. An orphan file can be cleaned later; never report a rolled-back deletion.
        logger.warn(error, "[gallery/delete] Could not clean unreferenced file for image %s", input.image.id);
      }
    }
    return { characterCopiesRemoved: characterCopies.length, personaCopiesRemoved: personaCopies.length, filesRemoved };
  };
  return { removeMetadata, cleanupFiles };
}

export async function deleteChatGalleryImageEverywhere(
  input: Parameters<typeof prepareChatGalleryImageDeletion>[0],
): Promise<ChatGalleryCascadeDeletionResult> {
  const plan = await prepareChatGalleryImageDeletion(input);
  await input.db.transaction(plan.removeMetadata);
  return plan.cleanupFiles();
}
