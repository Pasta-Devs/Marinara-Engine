// A card's gallery pictures, its clips and its uploaded videos, through either door (#10015): the card door
// (`/characters/:id/...`) or the persona door (`/characters/personas/:id/...`). Moved out of
// routes/characters.routes.ts (#10605); the route reads the request, checks the card exists through its door, and
// answers what these return. The files themselves are in platform/card-media-files.ts.
import {
  CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS,
  chatPlayerCardId,
  parseChatImageGenerationRecord,
  type CardLibrary,
  type CharacterData,
  type ConversationCallCharacterVideoClipKind,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { newId } from "../../utils/id-generator.js";
import {
  createCharactersStorage,
  personaCardRowFromStored,
  withCardUpdateQueue,
} from "../storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createGameSceneVideosStorage, parseSceneVideoCharacterIds } from "../storage/game-scene-videos.storage.js";
import { galleryVideoRoot, withCardLock } from "../storage/card-library-folders.js";
import { getConversationCallCharacterVideoManifest } from "../conversation/call-character-videos.service.js";
import { removeSavedVideoFromDisk } from "../video/video-generation.js";
import { downloadGreetingImage } from "../image/greeting-image-bake.js";
import {
  findGalleryRowByFilename,
  resolveStoredGalleryFile,
  unlinkGalleryFileIfUnreferenced,
} from "../image/gallery-file-lifecycle.js";
import { removeUnattachedAvatarFile } from "../image/avatar-file-lifecycle.js";
import {
  loadEntityImageGenerationSources,
  repairEntityImageVariants,
  resolveEntityImageGeneration,
} from "../image/entity-image-variants.js";
import { validateImageAssetFile } from "../../utils/media-file-security.js";
import { parseUrl } from "../../utils/parse-url.js";
import {
  cleanUpOriginalHome,
  copyGalleryImageToAvatar,
  discardGalleryPictureFile,
  ensureCardGalleryDir,
  isUnsafePathSegment,
  listCardCleanUpOriginalIds,
  openGalleryPictureFile,
  openGalleryVideoFile,
  readGalleryVideoManifest,
  removeCardCleanUpOriginal,
  removeGalleryVideoClip,
  replaceGalleryImageFile,
  restoreCleanUpOriginal,
  writeGalleryPictureFile,
  writeGalleryUploadFile,
  writeUploadedGalleryVideo,
  type GalleryVideoEntry,
  type UploadedFilePart,
} from "../../platform/card-media-files.js";
import { refuse } from "./card-refusal.js";
import { personaApi } from "./card-writes.js";

type CardKind = "character" | "persona";

const CALL_VIDEO_CLIP_LABELS = {
  idle: "Idle",
  talking: "Talking",
  laughing: "Laughing",
  angry: "Angry",
  crying: "Crying",
  sighing: "Sighing",
} as const;

function toGalleryVideoClip(input: {
  entry: GalleryVideoEntry;
  entityId: string;
  entityKind: "character" | "persona";
}) {
  const routeBase =
    input.entityKind === "character"
      ? `/api/characters/${input.entityId}/gallery/videos/file`
      : `/api/characters/personas/${input.entityId}/gallery/videos/file`;
  return {
    id: `uploaded:${input.entry.id}`,
    source: "uploaded-video" as const,
    label: input.entry.label || "Uploaded video",
    prompt: input.entry.prompt,
    status: "ready" as const,
    url: `${routeBase}/${encodeURIComponent(input.entry.filename)}`,
    createdAt: input.entry.createdAt,
    updatedAt: input.entry.updatedAt,
    origin: "uploaded" as const,
    durationSeconds: input.entry.durationSeconds,
    trimStartSeconds: null,
    trimEndSeconds: null,
    aspectRatio: input.entry.aspectRatio,
    provider: input.entry.provider,
    model: input.entry.model,
    chatId: null,
    chatName: null,
    clipKind: null,
  };
}

async function listGalleryVideoClips(root: string, entityId: string, entityKind: "character" | "persona") {
  const manifest = await readGalleryVideoManifest(root, entityId);
  return manifest.videos.map((entry) => toGalleryVideoClip({ entry, entityId, entityKind }));
}

export function readCharacterDisplayName(raw: unknown, fallback = "Character") {
  const data = parseJsonRecord(raw);
  return typeof data.name === "string" && data.name.trim() ? data.name.trim() : fallback;
}

function parseCharacterIdList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

/**
 * Whether a card plays in a chat, as a cast member or as the player (#10015, one door). A card moved to the other
 * library keeps its place in both, so its scene clips follow it either way.
 */
function chatHoldsCard(
  chat: { characterIds: unknown; personaId?: string | null; personaCharacterId?: string | null },
  cardId: string,
) {
  return parseCharacterIdList(chat.characterIds).includes(cardId) || chatPlayerCardId(chat) === cardId;
}

export function parseConversationCallClipKind(value: string): ConversationCallCharacterVideoClipKind | null {
  return CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS.includes(value as ConversationCallCharacterVideoClipKind)
    ? (value as ConversationCallCharacterVideoClipKind)
    : null;
}

/** The gallery storage of a door: persona pictures on the persona door, character pictures on the card door. */
function galleryOf(db: DB, kind: CardKind) {
  return kind === "persona" ? createPersonaGalleryStorage(db) : createCharacterGalleryStorage(db);
}

/** The card's gallery image `imageId`, or null when it has none by that id. */
export async function getCardGalleryImage(db: DB, kind: CardKind, id: string, imageId: string) {
  const image = await galleryOf(db, kind).getById(imageId);
  const owner = image ? ("characterId" in image ? image.characterId : image.personaId) : null;
  return image && owner === id ? image : null;
}

/**
 * The uploaded-video folder of a card, from the library it is filed in now, so the character and persona
 * video routes find a card's clips after a Move. Null when no card has that id.
 */
async function cardVideoRoot(db: DB, id: string) {
  const card = await createCharactersStorage(db).getById(id);
  return card ? galleryVideoRoot(card.library) : null;
}

/**
 * Read a card's per-library folder without the lock, and on a miss once more under it: a read that landed
 * while a Move renamed the folder waits for the move and reads the new place, while reads never wait behind
 * an upload in the common case.
 */
async function readOrWaitForMove<T>(id: string, read: () => Promise<T | null>): Promise<T | null> {
  return (await read()) ?? withCardLock(id, read);
}

/** The card's uploaded gallery videos, from the library it is filed in now. */
async function uploadedVideoClipsOf(db: DB, id: string, entityKind: "character" | "persona") {
  const clips = await readOrWaitForMove(id, async () => {
    const videoRoot = await cardVideoRoot(db, id);
    const found = videoRoot ? await listGalleryVideoClips(videoRoot, id, entityKind) : [];
    return found.length > 0 ? found : null;
  });
  return clips ?? [];
}

/** Open one uploaded gallery video of the card, validated; null when there is none. */
export function openUploadedVideo(db: DB, id: string, filename: string) {
  return readOrWaitForMove(id, async () => {
    const videoRoot = await cardVideoRoot(db, id);
    if (!videoRoot) return null;
    return openGalleryVideoFile(videoRoot, id, filename);
  });
}

/**
 * Save an uploaded gallery video under the card lock, into the folder of the library the card is filed in now, so a
 * Move can't rename the folder away mid-write (#10015). `notFound` is the door's "not found" text.
 */
export async function saveUploadedVideo(db: DB, kind: CardKind, id: string, data: UploadedFilePart, notFound: string) {
  const entry = await withCardLock(id, async () => {
    const videoRoot = await cardVideoRoot(db, id);
    if (!videoRoot) {
      data.file.resume();
      return "missing" as const;
    }
    return writeUploadedGalleryVideo(videoRoot, id, data);
  });
  if (entry === "missing") return refuse(404, notFound);
  if (entry === "too-large") return refuse(413, "Gallery video uploads must be 250 MB or smaller.");
  return toGalleryVideoClip({ entry, entityId: id, entityKind: kind });
}

/** Remove one uploaded gallery video of the card; false when it has none by that clip id. */
export function removeUploadedVideo(db: DB, id: string, clipId: string) {
  return withCardLock(id, async () => {
    const videoRoot = await cardVideoRoot(db, id);
    return videoRoot ? removeGalleryVideoClip(videoRoot, id, clipId) : false;
  });
}

/** The card's gallery, each picture with its generation record, its "Undo clean up" state and its URL. */
export async function listCardGallery(db: DB, kind: CardKind, id: string, urlBase: string) {
  await repairEntityImageVariants(db, kind, id);
  const images =
    kind === "persona"
      ? await createPersonaGalleryStorage(db).listByPersonaId(id)
      : await createCharacterGalleryStorage(db).listByCharacterId(id);
  const kept = await listCardCleanUpOriginalIds(id);
  const generationSources = await loadEntityImageGenerationSources(db, images);
  return Promise.all(
    images.map(async (img) => ({
      ...img,
      generation: await resolveEntityImageGeneration(db, img, generationSources),
      hasCleanUpOriginal: kept.has(img.id),
      url: `${urlBase}/gallery/file/${encodeURIComponent(img.filePath.split("/").pop()!)}`,
    })),
  );
}

/**
 * Every clip of a card, newest first: its video call clips, its custom call clips, its uploaded videos, and the scene
 * clips of the chats it plays in. `label` names the card when it has no name ("Character" or "Persona").
 */
export async function listCardClips(
  db: DB,
  kind: CardKind,
  id: string,
  card: { data: unknown; avatarPath?: string | null },
  label: string,
) {
  const cardName = readCharacterDisplayName(card.data, label);
  const callManifest = await getConversationCallCharacterVideoManifest({
    characterId: id,
    characterName: cardName,
    avatarPath: card.avatarPath ?? null,
  });
  const callClips = callManifest.clips.map((clip) => ({
    id: `call:${clip.kind}`,
    source: "conversation-call" as const,
    label: CALL_VIDEO_CLIP_LABELS[clip.kind] ?? clip.kind,
    prompt: "",
    status: clip.status,
    url: clip.url,
    createdAt: clip.updatedAt ?? null,
    updatedAt: clip.updatedAt,
    origin: clip.origin ?? null,
    durationSeconds: null,
    trimStartSeconds: clip.trimStartSeconds ?? null,
    trimEndSeconds: clip.trimEndSeconds ?? null,
    aspectRatio: "16:9",
    provider: "",
    model: "",
    chatId: null,
    chatName: null,
    clipKind: clip.kind,
  }));
  const customCallClips = callManifest.customClips.map((clip) => ({
    id: `custom-call:${clip.id}`,
    source: "conversation-call-custom" as const,
    label: clip.label,
    prompt: clip.prompt,
    status: clip.status,
    url: clip.url,
    createdAt: clip.createdAt,
    updatedAt: clip.updatedAt,
    origin: clip.origin ?? null,
    durationSeconds: null,
    trimStartSeconds: clip.trimStartSeconds ?? null,
    trimEndSeconds: clip.trimEndSeconds ?? null,
    aspectRatio: "16:9",
    provider: "",
    model: "",
    chatId: null,
    chatName: null,
    clipKind: "custom" as const,
  }));

  const chatsStorage = createChatsStorage(db);
  const sceneVideos = createGameSceneVideosStorage(db);
  const allChats = await chatsStorage.list();
  const relatedChats = allChats.filter((chat) => chatHoldsCard(chat, id));
  const sceneVideoGroups = await Promise.all(
    relatedChats.map(async (chat) => ({
      chat,
      videos: await sceneVideos.listByChatId(chat.id),
    })),
  );
  const sceneClips = sceneVideoGroups.flatMap(({ chat, videos }) =>
    videos
      // A Conversation clip names who it shows; it reaches the card's gallery only when the card is one of
      // them. Untagged clips (older ones, Roleplay and Game Mode) keep belonging to the whole chat.
      .filter((video) => parseSceneVideoCharacterIds(video.characterIds)?.includes(id) ?? true)
      .map((video) => {
        const filename = video.filePath.split("/").pop() ?? "";
        const routePrefix = chat.mode === "game" ? "/api/game" : "/api/gallery";
        return {
          id: `scene:${video.id}`,
          source: chat.mode === "game" ? ("game-scene" as const) : ("scene-video" as const),
          label: chat.mode === "game" ? "Game scene" : "Scene video",
          prompt: video.prompt,
          status: "ready" as const,
          url: `${routePrefix}/scene-videos/file/${encodeURIComponent(chat.id)}/${encodeURIComponent(filename)}`,
          createdAt: video.createdAt,
          updatedAt: video.createdAt,
          origin: null,
          durationSeconds: video.durationSeconds,
          trimStartSeconds: null,
          trimEndSeconds: null,
          aspectRatio: video.aspectRatio,
          provider: video.provider,
          model: video.model,
          chatId: chat.id,
          chatName: chat.name,
          clipKind: null,
        };
      }),
  );
  const uploadedVideoClips = await uploadedVideoClipsOf(db, id, kind);

  const clips = [...customCallClips, ...callClips, ...uploadedVideoClips, ...sceneClips].sort((left, right) => {
    const leftTime = Date.parse(left.updatedAt ?? left.createdAt ?? "") || 0;
    const rightTime = Date.parse(right.updatedAt ?? right.createdAt ?? "") || 0;
    return rightTime - leftTime;
  });

  return { clips, callVideoGenerating: callManifest.generating };
}

/** Delete a scene clip from the card's gallery (and its chat); false when the card has no such clip. */
export async function removeCardSceneClip(db: DB, id: string, sceneVideoId: string) {
  const chatsStorage = createChatsStorage(db);
  const sceneVideos = createGameSceneVideosStorage(db);
  // Id-only lookup: the owning chat is only known after the read (permanent-lease risk accepted, #5611).
  const video = await sceneVideos.getById(sceneVideoId);
  if (!video) return false;

  const chat = await chatsStorage.getById(video.chatId);
  // As in the list: a tagged clip belongs only to the cards it shows; an untagged one to the whole chat.
  const shown = parseSceneVideoCharacterIds(video.characterIds)?.includes(id) ?? true;
  if (!chat || !chatHoldsCard(chat, id) || !shown) {
    return false;
  }

  await removeSavedVideoFromDisk(video.filePath);
  await sceneVideos.remove(video.id, video.chatId);
  return true;
}

/** Save a gallery upload of the card with the extension `ext` (already checked), in the library it is filed in now. */
export async function saveCardGalleryUpload(
  db: DB,
  kind: CardKind,
  id: string,
  data: UploadedFilePart,
  ext: string,
  urlBase: string,
) {
  const target = await ensureCardGalleryDir(id, (await createCharactersStorage(db).getById(id))?.library ?? kind);
  const filename = `${newId()}${ext}`;

  const written = await writeGalleryUploadFile(target.dir, filename, data);
  if (!written) {
    return refuse(400, "Unsupported or invalid image");
  }

  const fields = data.fields as Record<string, { value?: string } | undefined>;
  const prompt = fields?.prompt?.value ?? "";
  const provider = fields?.provider?.value ?? "";
  const model = fields?.model?.value ?? "";
  const generationValue = fields?.generation?.value;
  const generation =
    generationValue && generationValue.length <= 800_000 ? parseChatImageGenerationRecord(generationValue) : null;
  if (generationValue && !generation) {
    await written.discard();
    return refuse(400, "Invalid image generation metadata");
  }
  const width = fields?.width?.value ? parseInt(fields.width.value, 10) : undefined;
  const height = fields?.height?.value ? parseInt(fields.height.value, 10) : undefined;
  const row = {
    filePath: `${target.folder}/${filename}`,
    generation,
    prompt,
    provider,
    model,
    width: Number.isFinite(width) ? width : undefined,
    height: Number.isFinite(height) ? height : undefined,
  };

  try {
    const image =
      kind === "persona"
        ? await createPersonaGalleryStorage(db).create({ personaId: id, ...row })
        : await createCharacterGalleryStorage(db).create({ characterId: id, ...row });

    return {
      ...image,
      url: `${urlBase}/gallery/file/${encodeURIComponent(filename)}`,
    };
  } catch (err) {
    // Roll back the just-written file so a metadata failure can't strand an orphan on disk.
    await written.discard();
    logger.error(err, "Failed to persist %s gallery image for %s", kind, id);
    return refuse(500, "Failed to save image metadata");
  }
}

/**
 * A gallery picture of the card by its file name, from any library: a picture address saved while the card was a
 * persona (a greeting, a background, a message) keeps loading after it moved to Characters (#10015). Same image rows,
 * same owner and filename checks. `w` asks for the preview size.
 */
export async function openCardGalleryPicture(db: DB, id: string, filename: string, w: string | undefined) {
  const image = findGalleryRowByFilename(await createCharacterGalleryStorage(db).listByCharacterId(id), filename);
  return openGalleryPictureFile(image, w);
}

/** Delete a gallery image of the card; false when the card has no image by that id. */
export async function deleteCardGalleryImage(db: DB, kind: CardKind, id: string, imageId: string) {
  const image = await getCardGalleryImage(db, kind, id, imageId);
  if (!image) return false;
  const storage = createCharactersStorage(db);

  await galleryOf(db, kind).remove(imageId);
  await withCardUpdateQueue(id, async () => {
    const character = await storage.getById(id);
    if (!character) return null;
    const characterData = parseJsonRecord(character.data);
    const extensions = parseJsonRecord(characterData.extensions);
    if (extensions.characterSheetImageId !== imageId) return character;
    return storage.update(
      id,
      {
        extensions: { characterSheetImageId: null, useCharacterSheetAsReference: false },
      } as Partial<CharacterData>,
      undefined,
      { skipVersionSnapshot: true, mergeExtensions: true },
    );
  });
  await unlinkGalleryFileIfUnreferenced({ db, filePath: image.filePath });
  if (!isUnsafePathSegment(id)) await removeCardCleanUpOriginal(id, imageId);
  return true;
}

/**
 * Make a gallery image the card's avatar, from a copy of it. `notFound` is the door's "not found" text; on the persona
 * door a card that has left the persona library is not found.
 */
export async function useGalleryImageAsAvatar(db: DB, kind: CardKind, id: string, imageId: string, notFound: string) {
  const persona = kind === "persona";
  const storage = createCharactersStorage(db);
  const image = await getCardGalleryImage(db, kind, id, imageId);
  if (!image) {
    return refuse(404, "Gallery image not found");
  }

  let avatarPath: string | null = null;
  // Set once the avatar write commits: from then on the card points at the copy, so it is never removed.
  let written = false;
  try {
    avatarPath = await copyGalleryImageToAvatar(kind, id, image.filePath, image.id);
    const copied = avatarPath;
    // The library check, the write and the answer share the card's queue, which a Move waits on too: the
    // persona door never writes a card that has just left the persona library, nor answers 404 after a write.
    const answer = await withCardUpdateQueue(id, async () => {
      if (persona && !(await storage.getPersona(id))) return null;
      const updated = await storage.updateAvatar(id, copied, { clearCrop: true });
      if (!updated) return null;
      written = true;
      // The answer is built from the committed row, with no second read that could fail after the save.
      return persona ? personaApi(personaCardRowFromStored(updated)) : updated;
    });
    if (answer) return answer;
    if (!written) await removeUnattachedAvatarFile({ avatarPath });
    return refuse(404, notFound);
  } catch (error) {
    // The avatar is saved: never remove the copy or call it a failed upload.
    if (written) throw error;
    // The write is one transaction: when it threw, nothing points at the copy.
    if (avatarPath) await removeUnattachedAvatarFile({ avatarPath });
    logger.warn(error, "Failed to set %s %s avatar from gallery image %s", kind, id, imageId);
    return refuse(400, "Gallery image could not be used as an avatar");
  }
}

/**
 * Where a replace or restore writes: the card's gallery folder in the library it is filed in now (the route's
 * library if the row is gone), and the folder that keeps the image's "Undo clean up" original, in either library.
 */
async function cardGalleryWrite(db: DB, id: string, imageId: string, routeLibrary: CardLibrary) {
  const target = await ensureCardGalleryDir(
    id,
    (await createCharactersStorage(db).getById(id))?.library ?? routeLibrary,
  );
  return { ...target, originalDir: (await cleanUpOriginalHome(id, imageId))?.dir ?? target.dir };
}

/** The gallery's "Clean up": swap the image's picture for the upload `readUpload` reads. */
export async function replaceCardGalleryImage(
  db: DB,
  kind: CardKind,
  id: string,
  image: { id: string; filePath: string; width?: number | null; height?: number | null },
  urlBase: string,
  readUpload: () => Promise<UploadedFilePart | undefined>,
) {
  return replaceGalleryImageFile({
    readUpload,
    db,
    ...(await cardGalleryWrite(db, id, image.id, kind)),
    urlBase,
    image,
    save: (patch) => galleryOf(db, kind).replaceFile(image.id, patch),
  });
}

/** "Undo clean up": put the image's first picture back. */
export async function restoreCardGalleryOriginal(
  db: DB,
  kind: CardKind,
  id: string,
  image: { id: string; filePath: string },
  urlBase: string,
) {
  return restoreCleanUpOriginal({
    db,
    ...(await cardGalleryWrite(db, id, image.id, kind)),
    urlBase,
    image,
    save: (patch) => galleryOf(db, kind).replaceFile(image.id, patch),
  });
}

/**
 * Saves web images from the greetings into the character's gallery, only when the user asks (#7221); the editor then
 * points the greetings at the saved copies. A URL already saved (`bakedImages`) whose copy is still valid is not
 * downloaded again.
 */
export async function bakeGreetingImages(
  db: DB,
  char: { id: string; library?: string | null },
  urls: string[],
  bakedImages: Array<{ url: string; file: string }>,
) {
  const characterGallery = createCharacterGalleryStorage(db);
  // Paths use the stored id, never the raw route parameter.
  const id = char.id;

  const { dir, folder } = await ensureCardGalleryDir(id, char.library);
  const results: Array<{ url: string; file?: string; error?: string }> = [];
  const gallery = bakedImages.length ? await characterGallery.listByCharacterId(id) : [];
  for (const url of new Set(urls)) {
    const cached = bakedImages.find((entry) => entry.url === url);
    const row = cached ? findGalleryRowByFilename(gallery, cached.file) : null;
    const stored = row ? resolveStoredGalleryFile(row.filePath) : null;
    const validCopy = stored ? await validateImageAssetFile(stored.absolutePath, stored.filename) : null;
    if (stored && validCopy) {
      await validCopy.handle.close();
      results.push({ url, file: stored.filename });
      continue;
    }
    let image: Awaited<ReturnType<typeof downloadGreetingImage>>;
    try {
      image = await downloadGreetingImage(url);
    } catch (error) {
      logger.warn(error, "Could not download a greeting image from %s for character %s", parseUrl(url)?.host, id);
      results.push({ url, error: error instanceof Error ? error.message : "Download failed" });
      continue;
    }
    // App-generated name; nothing from the URL reaches the file system.
    const file = `${newId()}.${image.ext}`;
    let written = false;
    try {
      await writeGalleryPictureFile(dir, file, image.buffer);
      written = true;
      await characterGallery.create({
        characterId: id,
        filePath: `${folder}/${file}`,
        width: image.width,
        height: image.height,
      });
      results.push({ url, file });
    } catch (error) {
      if (written) await discardGalleryPictureFile(dir, file);
      // Storage errors can name server paths, so the client gets a plain message.
      logger.error(error, "Could not store a greeting image for character %s", id);
      results.push({ url, error: "The image could not be stored" });
    }
  }
  return { results };
}
