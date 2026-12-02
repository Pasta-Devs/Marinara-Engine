// ──────────────────────────────────────────────
// Folders a card owns per library (#10015, D4a)
//
// A card's avatar models live in `avatar-models/<library>/<id>` and its uploaded gallery videos in
// `gallery/<library>-videos/<id>`, so a card that moves to the other library takes both folders along.
// Gallery images and sprites stay where they are: their paths are stored on the rows.
//
// A move renames the folders before it writes the new library. A stop in between leaves a folder under
// the wrong library, so every start puts each folder back under the library its card is filed in.
// ──────────────────────────────────────────────
import { mkdir, readdir, rename, stat } from "node:fs/promises";
import { join } from "node:path";
import { avatarOwnerRefSchema, type CardLibrary } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { eq } from "../../db/file-query.js";
import { characters } from "../../db/schema/index.js";
import { logger } from "../../lib/logger.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { resolveInside } from "../../utils/security.js";
import { AVATAR_MODELS_DIR, avatarOwnerDir, moveAvatarOwner } from "../avatars/storage.js";

export const CARD_LIBRARIES: readonly CardLibrary[] = ["character", "persona"];

/** Where each library's uploaded gallery videos live, one folder per card. */
export const GALLERY_VIDEO_ROOTS: Record<CardLibrary, string> = {
  character: join(DATA_DIR, "gallery", "character-videos"),
  persona: join(DATA_DIR, "gallery", "persona-videos"),
};

/** The video folder of a card filed in `library` (a missing or unknown library is "character"). */
export function galleryVideoRoot(library: string | null | undefined) {
  return GALLERY_VIDEO_ROOTS[library === "persona" ? "persona" : "character"];
}

/** Whether a card with this id is filed in `library`. Check it inside `withCardLock` before a folder write. */
export async function cardIsFiledIn(db: DB, id: string, library: CardLibrary) {
  const [row] = await db.select({ library: characters.library }).from(characters).where(eq(characters.id, id));
  return !!row && (row.library === "persona" ? "persona" : "character") === library;
}

const cardLocks = new Map<string, Promise<unknown>>();
const cardLockWaiters = new Map<string, number>();

/** How many tasks wait for this card's lock right now (diagnostics; regressions use it to see a queued read). */
export function cardLockWaiting(id: string) {
  return cardLockWaiters.get(id) ?? 0;
}

/**
 * Run `task` while nothing else changes this card's library or writes its per-library folders. Keyed by
 * card id only, so a move and a write that found the card under either library wait for each other: the
 * move holds it across the folder renames and the library write, and a writer resolves its folder from
 * the card's library inside it. Not reentrant; the avatar owner lock may be taken inside it, never around.
 */
export function withCardLock<T>(id: string, task: () => Promise<T>): Promise<T> {
  const previous = cardLocks.get(id);
  let next: Promise<T>;
  if (previous) {
    cardLockWaiters.set(id, (cardLockWaiters.get(id) ?? 0) + 1);
    next = previous
      .catch(() => undefined)
      .then(() => {
        const left = (cardLockWaiters.get(id) ?? 1) - 1;
        if (left > 0) cardLockWaiters.set(id, left);
        else cardLockWaiters.delete(id);
        return task();
      });
  } else {
    next = task();
  }
  cardLocks.set(id, next);
  void next
    .finally(() => {
      if (cardLocks.get(id) === next) cardLocks.delete(id);
    })
    .catch(() => undefined);
  return next;
}

/** A folder already exists on the other side of a move; nothing was renamed. */
export class CardFolderConflictError extends Error {
  readonly statusCode = 409 as const;
  constructor(message: string) {
    super(message);
    this.name = "CardFolderConflictError";
  }
}

async function exists(path: string) {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

function videoDir(library: CardLibrary, id: string) {
  return resolveInside(GALLERY_VIDEO_ROOTS[library], id);
}

/** Rename the card's video folder to the other library. False when it has none. */
async function moveVideoFolder(id: string, from: CardLibrary, to: CardLibrary) {
  const source = videoDir(from, id);
  if (!(await exists(source))) return false;
  const target = videoDir(to, id);
  if (await exists(target)) throw new CardFolderConflictError("This card already has videos in the other library.");
  // The other library's video folder may not exist yet.
  await mkdir(GALLERY_VIDEO_ROOTS[to], { recursive: true });
  await rename(source, target);
  return true;
}

/**
 * Move every folder the card owns from one library's place to the other's. All or nothing: a failure
 * puts back what already moved, and a folder already waiting on the other side refuses the move.
 * Returns an undo that puts the folders back (for a library write that fails after this).
 */
export async function moveCardFolders(id: string, from: CardLibrary, to: CardLibrary) {
  if (from === to) return async () => undefined;
  // An id outside the avatar owner pattern (an old import) can't have an avatar folder; only its videos move.
  const canHaveAvatar = avatarOwnerRefSchema.safeParse({ ownerType: to, ownerId: id }).success;
  if (canHaveAvatar && (await exists(avatarOwnerDir({ ownerType: to, ownerId: id })))) {
    throw new CardFolderConflictError("This card already has an avatar in the other library.");
  }
  if (await exists(videoDir(to, id))) {
    throw new CardFolderConflictError("This card already has videos in the other library.");
  }
  const movedAvatar = canHaveAvatar && (await moveAvatarOwner({ ownerType: from, ownerId: id }, to));
  let movedVideos = false;
  try {
    movedVideos = await moveVideoFolder(id, from, to);
  } catch (error) {
    if (movedAvatar) await moveAvatarOwner({ ownerType: to, ownerId: id }, from).catch(() => undefined);
    throw error;
  }
  return async () => {
    if (movedVideos) await moveVideoFolder(id, to, from).catch(() => undefined);
    if (movedAvatar) await moveAvatarOwner({ ownerType: to, ownerId: id }, from).catch(() => undefined);
  };
}

async function folderNames(root: string) {
  try {
    return (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((e) => e.name);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

/**
 * Start-up repair: a folder filed under the other library than its card's (a move stopped between the
 * rename and the library write) moves back under the card's library. A folder whose card is gone, or
 * that exists on both sides, is left alone and logged. Reads only the folders that exist, never every card.
 */
export async function reconcileCardLibraryFolders(db: DB) {
  const libraryById = new Map<string, CardLibrary>();
  for (const row of await db.select({ id: characters.id, library: characters.library }).from(characters)) {
    libraryById.set(row.id, row.library === "persona" ? "persona" : "character");
  }
  let moved = 0;
  for (const library of CARD_LIBRARIES) {
    const owners = [
      { kind: "avatar", ids: await folderNames(join(AVATAR_MODELS_DIR, library)) },
      { kind: "videos", ids: await folderNames(GALLERY_VIDEO_ROOTS[library]) },
    ] as const;
    for (const { kind, ids } of owners) {
      for (const id of ids) {
        const filed = libraryById.get(id);
        if (!filed || filed === library) continue;
        try {
          if (kind === "avatar") {
            if (await exists(avatarOwnerDir({ ownerType: filed, ownerId: id }))) {
              logger.warn({ id, library, filed }, "[card-folders] Avatar folder exists in both libraries; left as is");
              continue;
            }
            await moveAvatarOwner({ ownerType: library, ownerId: id }, filed);
          } else {
            if (await exists(videoDir(filed, id))) {
              logger.warn({ id, library, filed }, "[card-folders] Video folder exists in both libraries; left as is");
              continue;
            }
            await moveVideoFolder(id, library, filed);
          }
          moved++;
        } catch (error) {
          logger.warn({ err: error, id, kind }, "[card-folders] Could not move a folder back to its card's library");
        }
      }
    }
  }
  if (moved > 0) logger.info({ moved }, "[card-folders] Moved card folders back under their card's library");
  return moved;
}
