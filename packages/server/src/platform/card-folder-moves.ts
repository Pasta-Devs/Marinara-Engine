// Moves a card's per-library folders (#10015). Which folders a card owns lives in
// services/storage/card-library-folders.ts.
//
// A move renames the folders before it writes the new library. A stop in between leaves a folder under
// the wrong library, so every start puts each folder back under the library its card is filed in.
import { mkdir, readdir, rename, stat } from "node:fs/promises";
import { join } from "node:path";
import { avatarOwnerRefSchema, type CardLibrary } from "@marinara-engine/shared";
import type { DB } from "../db/connection.js";
import { characters } from "../db/schema/index.js";
import { logger } from "../lib/logger.js";
import { resolveInside } from "../utils/security.js";
import { AVATAR_MODELS_DIR, avatarOwnerDir, moveAvatarOwner } from "../services/avatars/storage.js";
import {
  CARD_LIBRARIES,
  CardFolderConflictError,
  GALLERY_VIDEO_ROOTS,
} from "../services/storage/card-library-folders.js";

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
